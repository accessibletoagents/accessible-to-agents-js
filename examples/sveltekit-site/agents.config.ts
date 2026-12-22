import { defineConfig } from '@accessibletoagents/sveltekit';
import bakery from '../shared/bakery.json';

// Everything Accessible to Agents does on this site, in one place.
export default defineConfig({
  name: bakery.name,
  description: bakery.description,
  // Your site's public address (with its folder, if it's in one). Needed in production.
  siteUrl: process.env.SITE_URL,
  // No sitemap.xml here, so list the pages.
  pages: bakery.pages.map((page) => ({ path: page.path })),
  robots: { training: 'block' },
  contentSignals: { aiTrain: false },
});
