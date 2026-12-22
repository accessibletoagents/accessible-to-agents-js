import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// SvelteKit 3 takes its config here. BASE_PATH puts the site in a folder,
// as on accessibletoagents.com/demo/sveltekit.
export default defineConfig({
  plugins: [
    sveltekit({
      adapter: adapter(),
      paths: { base: process.env.BASE_PATH ?? '' },
    }),
  ],
  // The demos share their content and styles from ../shared.
  server: { fs: { allow: ['..'] } },
});
