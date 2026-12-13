/**
 * Central site configuration — the single file most users need to edit.
 *
 * Everything that used to be scattered across the old Jekyll setup
 * (nav, social links, CDN prefix, quality settings…) lives here.
 */

export type ImageFormat = 'avif' | 'webp' | 'jxl';

export interface NavItem {
  label: string;
  href: string;
}

export interface SocialItem {
  icon: 'github' | 'x' | 'flickr' | 'instagram' | 'mail' | 'rss' | 'globe';
  label: string;
  href: string;
}

export const site = {
  /** Site title shown in the header, <title> and RSS */
  title: 'Gallery',

  /** Short tagline shown on the home page */
  tagline: 'A quiet place for photographs.',

  /** Fallback meta description */
  description: 'A photography gallery built with Astro.',

  /** html lang attribute */
  lang: 'en',

  author: {
    name: 'Your Name',
    email: 'you@example.com',
  },

  /** Header navigation */
  nav: [
    { label: 'About', href: '/about' },
    { label: 'Contact', href: '/contact' },
  ] as NavItem[],

  /**
   * Social links shown in the footer.
   * `icon` must be a key supported by the Icon component.
   */
  social: [
    { icon: 'github', label: 'GitHub', href: 'https://github.com/' },
    { icon: 'flickr', label: 'Flickr', href: 'https://www.flickr.com/' },
    { icon: 'x', label: 'X (Twitter)', href: 'https://x.com/' },
  ] as SocialItem[],

  /**
   * Image pipeline.
   *
   * `cdn` accepts any weserv-compatible instance, including one you
   * self-host (https://github.com/weserv/images). The public wsrv.nl
   * service currently has AVIF output disabled; if your instance
   * supports it, add 'avif' in front of 'webp' below.
   */
  image: {
    cdn: 'https://wsrv.nl/?url=',
    formats: ['webp'] as ImageFormat[],
    quality: {
      thumb: 75,
      full: 85,
    },
    /** Inline tiny blur-up placeholders at build time */
    lqip: true,
    lightbox: {
      /** Width of the image loaded when the lightbox opens */
      maxWidth: 1920,
      /** Swap in the original file once the visitor zooms in */
      fullResOnZoom: true,
    },
  },
};
