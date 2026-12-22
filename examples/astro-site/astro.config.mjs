import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

// Middleware runs on requests only for pages rendered on demand, so: a
// server adapter and output: 'server'. BASE_PATH puts the site in a folder,
// as on accessibletoagents.com/demo/astro.
export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  base: process.env.BASE_PATH || undefined,
  trailingSlash: 'ignore',
});
