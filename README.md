# Gallery — a modern photography template

A fast, minimal, image-first gallery template built with [Astro](https://astro.build).

Dark-first design with a light mode, serif display type, masonry galleries,
a PhotoSwipe lightbox, cross-page view transitions — and an image pipeline
designed so visitors never download a byte they don't need.

## Quick start

```bash
npm install
npm run dev      # local dev server → http://localhost:4321
npm run build    # static build → dist/
```

Requirements: Node 20+ (Node 24 recommended).

## Adding a gallery

Drop a markdown file into `src/content/galleries/`:

```yaml
---
title: Hello World
date: 2025-04-14
description: Optional intro paragraph shown under the banner
place: Somewhere
camera: Your camera
card-image: 5        # optional, 0-based index of the cover for the home card
banner-image: 5      # optional, 0-based index of the banner (defaults to card-image)
banner-offset: 60    # optional vertical focal point in % (0 = top, 100 = bottom)
gallery:
  - image: https://example.com/photos/IMG_0124.jpg
    description: "Captions support <strong>inline HTML</strong>"
    width: 4032      # optional — skips the build-time size lookup
    height: 3024
  - image: https://example.com/photos/IMG_0125.jpg
---
```

Front matter is validated at build time — a mistake fails the build with a
clear message instead of silently rendering a broken page.

Coming from the old Jekyll version? Move your `_posts/*.md` files into
`src/content/galleries/` — the fields are compatible (only `excerpt` was
renamed to `description`).

## Where the images live

Keep images on your own storage (object storage, a VPS, Imgur, GitHub…)
and reference them by URL — the template never hosts your originals.

All delivery goes through [wsrv.nl](https://wsrv.nl), which resizes,
converts and caches on the fly:

- every image is served as **WebP** in a responsive `srcset` sized to the
  layout, with native lazy loading and build-time `aspect-ratio`
  placeholders (zero layout shift);
- the lightbox opens from the already-loaded thumbnail and only loads a
  viewport-sized image; the original file is fetched only when you zoom in;
- build-time placeholders (LQIP) and dimensions are cached in
  `.image-cache/`, so each image is looked up exactly once.

### Alternatives to the public CDN

The public wsrv.nl service currently has AVIF output disabled. Two options:

1. **Self-host** — [weserv/images](https://github.com/weserv/images) is open
   source. Point `site.image.cdn` at your instance and set
   `formats: ['avif', 'webp']` for a further 20–30% saving.
2. **Any weserv-compatible proxy** — anything speaking the same URL API works.

```ts
// src/site.config.ts
image: {
  cdn: 'https://wsrv.nl/?url=',   // or your own instance
  formats: ['webp'],              // ['avif', 'webp'] when supported
}
```

> Note: Imgur blocks external fetchers, so pass those URLs through your own
> proxy. The old `img.noobzone.ru` workaround no longer works.

## Configuration

Everything user-facing lives in `src/site.config.ts`: title, tagline,
navigation, social links, author, and the image pipeline.

Set your final domain in `astro.config.mjs` (`site:`) — it feeds the
canonical URLs, sitemap, RSS and Open Graph tags.

## Deployment

### GitHub Pages (default)

The repo ships with `.github/workflows/astro.yml`. In your repository
settings, set **Pages → Source = GitHub Actions** and push to `main`.
The build caches image metadata between runs, so builds stay fast.

For a project site (`user.github.io/repo`), Astro handles the base path
automatically from the repository — no configuration needed.

### Custom domain

Add your domain as a `CNAME` file in `public/` and configure DNS. Update
`site:` in `astro.config.mjs` and the URL in `public/robots.txt`.

## Performance

- 0 KB JavaScript on the home page; the gallery page loads PhotoSwipe
  (~12 KB gzipped) only when the lightbox is used
- AVIF/WebP `srcset` + precise `sizes` per slot
- inlined blur-up placeholders; the CDN serves stable URLs, so images are
  cached across pages and visits
- hover-prefetching of gallery pages + cross-document view transitions
- full `prefers-reduced-motion` support and keyboard-accessible lightbox

## License

MIT — see [LICENSE](LICENSE). The copyright of all sample images belongs to
the original rights holders.
