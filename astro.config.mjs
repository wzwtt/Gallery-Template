// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  // The final URL of the deployed site. Used for canonical URLs, the
  // sitemap, RSS and Open Graph tags. Change this to your own domain.
  site: 'https://gallery-template.wzwtt.eu.org',

  trailingSlash: 'ignore',

  integrations: [sitemap()],

  // Prefetch gallery pages when a visitor hovers a card so navigation
  // feels instant. Only small HTML documents are fetched.
  prefetch: {
    prefetchAll: true,
    defaultStrategy: 'hover',
  },

  build: {
    inlineStylesheets: 'auto',
  },
});
