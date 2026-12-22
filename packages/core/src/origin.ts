/**
 * The site's own address, which its pages are fetched from to make their
 * Markdown. Never taken from the request in production: a request's Host
 * header can say anything, and the server would fetch from it.
 *
 *   siteUrl in the config → that
 *   not in production     → the address the request came in on
 *   on Vercel             → the production address Vercel gives the project
 *   otherwise             → null: ask for siteUrl (see SITE_URL_MISSING)
 */
import type { ResolvedConfig } from './config.js';

export function siteOrigin(config: ResolvedConfig, requestOrigin: string): string | null {
  if (config.siteUrl) {
    return config.siteUrl;
  }
  const env = typeof process === 'undefined' ? {} : process.env;
  if (env.NODE_ENV !== 'production') {
    return requestOrigin;
  }
  return env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : null;
}

/** The answer when siteOrigin() is null. */
export function siteUrlMissing(): Response {
  return new Response(
    'Accessible to Agents: set siteUrl in agents.config (your site’s public address, e.g. https://example.com).\n',
    { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' } },
  );
}
