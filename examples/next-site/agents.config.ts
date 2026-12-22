import { defineConfig } from '@accessibletoagents/next';

// Everything Accessible to Agents does on this site, in one place.
export default defineConfig({
  name: 'Harbour Bakery',
  description: 'A small bakery by the harbour in Fareham: bread, cakes and coffee, baked every morning.',
  // Your site's public address. Needed in production (except on Vercel).
  siteUrl: process.env.SITE_URL,
  robots: { training: 'block' },
  contentSignals: { aiTrain: false },
});
