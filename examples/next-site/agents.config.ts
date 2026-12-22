import { defineConfig } from '@accessibletoagents/next';
import bakery from '../shared/bakery.json';

// Everything Accessible to Agents does on this site, in one place.
export default defineConfig({
  name: bakery.name,
  description: bakery.description,
  // Your site's public address (with its folder, if it's in one). Needed in
  // production, except on Vercel.
  siteUrl: process.env.SITE_URL,
  robots: { training: 'block' },
  contentSignals: { aiTrain: false },
});
