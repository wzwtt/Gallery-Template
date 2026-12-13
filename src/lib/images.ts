/**
 * Image pipeline.
 *
 * Everything here runs at BUILD time so visitors never pay for it:
 *
 * 1. Dimensions  — fetched once per unique image from the CDN's JSON
 *    endpoint (a few hundred bytes, no image download) and cached on
 *    disk (`.image-cache/`). Used for `aspect-ratio` placeholders
 *    (zero layout shift) and to cap the srcset tiers (never upscale).
 * 2. LQIP        — a ~24px WebP placeholder (a few hundred bytes) is
 *    fetched once and inlined as a base64 data URI, giving every image
 *    an instant blur-up background.
 *
 * Runtime URLs keep stable query strings so the CDN and the browser
 * cache them aggressively across pages.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { site, type ImageFormat } from '../site.config';

const { cdn, formats, quality } = site.image;

export interface ImageMeta {
  width: number;
  height: number;
  hasAlpha: boolean;
  /** Inlined base64 blur-up placeholder (data URI) or null */
  lqip: string | null;
}

/* ------------------------------------------------------------------ */
/* URL builders                                                        */
/* ------------------------------------------------------------------ */

function queryString(params: Record<string, string | number | boolean | undefined>): string {
  return Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => (v === true ? k : `${k}=${encodeURIComponent(String(v))}`))
    .join('&');
}

/** Build a CDN URL from an original image URL. */
export function cdnUrl(
  originalUrl: string,
  params: Record<string, string | number | boolean | undefined>,
): string {
  return `${cdn}${encodeURIComponent(originalUrl)}&${queryString(params)}`;
}

export interface CropOptions {
  /** Aspect ratio as [w, h] of the target box */
  aspect: [number, number];
  /** Vertical focal point in % (0 = top, 100 = bottom). Omit for smart crop. */
  focalY?: number;
}

interface UrlOptions {
  crop?: CropOptions;
  format?: ImageFormat;
  q?: number;
}

/**
 * URL for a specific display width. With a crop, the image is cut to the
 * exact target ratio (smart crop or focal point); otherwise the natural
 * ratio is preserved and upscaling is disabled.
 */
export function imageUrl(originalUrl: string, width: number, meta: ImageMeta | null, opts: UrlOptions = {}): string {
  const format = opts.format ?? formats[formats.length - 1];
  const q = opts.q ?? quality.thumb;

  if (opts.crop) {
    const [aw, ah] = opts.crop.aspect;
    const h = Math.round((width * ah) / aw);
    return cdnUrl(originalUrl, {
      w: width,
      h,
      fit: 'cover',
      // A focal point beats attention detection when provided
      focal: opts.crop.focalY !== undefined ? `0.5x${(opts.crop.focalY / 100).toFixed(3)}` : undefined,
      a: opts.crop.focalY === undefined ? 'attention' : undefined,
      q,
      output: format,
    });
  }

  // Never request a tier wider than the original
  let w = width;
  if (meta?.width && meta.width < w) w = meta.width;
  return cdnUrl(originalUrl, { w, q, output: format, we: true });
}

/** Build a srcset string for the given tiers. */
export function srcsetFor(
  originalUrl: string,
  meta: ImageMeta | null,
  tiers: number[],
  opts: UrlOptions = {},
): string {
  let usable = tiers;
  if (meta?.width) usable = tiers.filter((t) => t <= meta.width);
  if (usable.length === 0) usable = [Math.min(...tiers)];
  return usable.map((t) => `${imageUrl(originalUrl, t, meta, opts)} ${t}w`).join(', ');
}

/** srcset for a `<link rel=preload imagesrcset>` (fixed format, no negotiation). */
export function preloadSrcset(
  originalUrl: string,
  meta: ImageMeta | null,
  tiers: number[],
  opts: UrlOptions = {},
): string {
  return srcsetFor(originalUrl, meta, tiers, { ...opts, format: 'webp' });
}

export const FORMAT_MIME: Record<ImageFormat, string> = {
  avif: 'image/avif',
  webp: 'image/webp',
  jxl: 'image/jxl',
};

/* ------------------------------------------------------------------ */
/* Build-time metadata (dimensions + LQIP) with disk cache             */
/* ------------------------------------------------------------------ */

const CACHE_DIR = '.image-cache';
const memory = new Map<string, Promise<ImageMeta | null>>();

function cachePath(key: string): string {
  return join(CACHE_DIR, `${key}.json`);
}

/** fetch with timeout and bounded retries (the CDN throttles bursts). */
async function fetchWithRetry(url: string, attempts = 3): Promise<Response | null> {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (res.ok) return res;
      if (res.status >= 400 && res.status < 500 && res.status !== 429) return null;
    } catch {
      /* network error → retry */
    }
    await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** i));
  }
  return null;
}

async function fetchJson(originalUrl: string): Promise<Partial<ImageMeta> | null> {
  const res = await fetchWithRetry(`${cdn}${encodeURIComponent(originalUrl)}&output=json`);
  if (!res) return null;
  const data: unknown = await res.json();
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  if (typeof d.width !== 'number' || typeof d.height !== 'number') return null;
  return {
    width: d.width,
    height: d.height,
    hasAlpha: d.hasAlpha === true,
  };
}

async function fetchLqip(originalUrl: string): Promise<string | null> {
  const url = cdnUrl(originalUrl, { w: 24, q: 45, output: 'webp', we: true });
  const res = await fetchWithRetry(url);
  if (!res) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length === 0 || buf.length > 64 * 1024) return null;
  return `data:image/webp;base64,${buf.toString('base64')}`;
}

/**
 * Resolve an image's intrinsic size + LQIP placeholder.
 * Order: explicit size (front matter) → memory → disk → network.
 * Returns null when everything fails; callers must degrade gracefully.
 */
export async function getImageMeta(
  originalUrl: string,
  explicit?: { width?: number; height?: number },
): Promise<ImageMeta | null> {
  // No CDN lookup needed when the author wrote the size down
  if (explicit?.width && explicit?.height && !site.image.lqip) {
    return { width: explicit.width, height: explicit.height, hasAlpha: false, lqip: null };
  }

  const key = createHash('sha1').update(originalUrl).digest('hex');
  if (!memory.has(key)) {
    memory.set(
      key,
      (async (): Promise<ImageMeta | null> => {
        let meta: Partial<ImageMeta> | null = null;

        // 1. explicit front matter size
        if (explicit?.width && explicit?.height) {
          meta = { width: explicit.width, height: explicit.height, hasAlpha: false };
        } else {
          // 2. disk cache
          try {
            if (existsSync(cachePath(key))) {
              meta = JSON.parse(readFileSync(cachePath(key), 'utf8'));
            }
          } catch {
            meta = null;
          }
          // 3. network
          if (!meta) {
            meta = await fetchJson(originalUrl).catch(() => null);
            if (meta) {
              try {
                mkdirSync(CACHE_DIR, { recursive: true });
                writeFileSync(cachePath(key), JSON.stringify(meta));
              } catch {
                /* best effort */
              }
            } else {
              console.warn(
                `[images] could not fetch dimensions for ${originalUrl} — falling back to a 3:2 placeholder`,
              );
            }
          }
        }

        if (!meta?.width || !meta?.height) return null;

        let lqip: string | null = null;
        if (site.image.lqip) {
          try {
            if (existsSync(cachePath(`${key}.lqip`))) {
              lqip = readFileSync(cachePath(`${key}.lqip`), 'utf8');
            } else {
              lqip = await fetchLqip(originalUrl);
              if (lqip) {
                mkdirSync(CACHE_DIR, { recursive: true });
                writeFileSync(cachePath(`${key}.lqip`), lqip);
              } else {
                console.warn(`[images] could not fetch LQIP placeholder for ${originalUrl}`);
              }
            }
          } catch {
            lqip = null;
          }
        }

        return { width: meta.width, height: meta.height, hasAlpha: meta.hasAlpha === true, lqip };
      })(),
    );
  }
  return memory.get(key)!;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Promise pool with bounded concurrency. */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

/** Strip inline HTML from a caption to produce plain alt text. */
export function altFromHtml(html: string | undefined, fallback: string): string {
  if (!html) return fallback;
  const text = html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text || fallback;
}

/** Pick the index used for a card/banner cover, with a safe fallback. */
export function coverIndex(
  imageCount: number,
  preferred?: number,
): number {
  if (typeof preferred === 'number' && preferred >= 0 && preferred < imageCount) return preferred;
  return 0;
}

/** Make a string safe inside an inline `<script type="application/json">`. */
export function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}
