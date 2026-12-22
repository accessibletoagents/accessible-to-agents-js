// BASE_PATH puts the site in a folder, as on accessibletoagents.com/demo/nuxt.
export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  css: ['../shared/demo.css'],
  app: {
    baseURL: (process.env.BASE_PATH ?? '') + '/',
    head: { htmlAttrs: { lang: 'en-GB' } },
  },
  telemetry: false,
  devtools: { enabled: false },
});
