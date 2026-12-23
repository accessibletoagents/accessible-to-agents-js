/**
 * @accessibletoagents/nuxt: Accessible to Agents for Nuxt (and Nitro).
 *
 *   // server/middleware/agents.ts
 *   import { agentsMiddleware } from '@accessibletoagents/nuxt';
 *   import agentsConfig from '../../agents.config';
 *   export default agentsMiddleware(agentsConfig);
 *
 * It answers what agents ask for (llms.txt, /page.md, Accept: text/markdown,
 * /mcp, /.well-known/…) and adds a Link header to every other page so agents
 * find its Markdown. Server middleware runs for every request the Nuxt
 * server handles, so pages prerendered to static files (nuxt generate)
 * aren't covered.
 */
import { defineEventHandler, getRequestURL, sendWebResponse, setResponseHeader, getResponseHeader, toWebRequest, type H3Event } from 'h3';
import { createAgents, siteOrigin, siteUrlMissing, type AgentsConfig } from '@accessibletoagents/core';

export { defineConfig, type AgentsConfig } from '@accessibletoagents/core';

export function agentsMiddleware(config: AgentsConfig) {
  const agents = createAgents(config);

  return defineEventHandler(async (event: H3Event) => {
    // The full address, with Nuxt's baseURL (a site in a folder) put back.
    const url = fullUrl(event);
    const request = toWebRequest(event);
    const asked = new Request(url, { method: request.method, headers: request.headers, body: request.body, duplex: 'half' } as RequestInit);
    const route = agents.match(asked);
    const waitUntil = typeof (event as { waitUntil?: unknown }).waitUntil === 'function'
      ? (promise: Promise<unknown>) => (event as unknown as { waitUntil(p: Promise<unknown>): void }).waitUntil(promise)
      : undefined;

    if (!route) {
      // An AI agent's visit (only with `insights` set up), counted once Nuxt has sent the page
      // (on Node.js servers; elsewhere counted without checking the page loaded).
      // Nuxt's own internal requests (its error page is drawn by fetching /__nuxt_error) aren't visits.
      if (agents.config.insights.enabled && !url.pathname.includes('/__nuxt')) {
        const res = event.node?.res;
        if (res && typeof res.once === 'function') {
          res.once('finish', () => {
            const contentType = res.getHeader('content-type');
            const visit = agents.visit(asked, null, { status: res.statusCode, contentType: contentType === undefined ? null : String(contentType), contentLength: Number(res.getHeader('content-length')) || null });
            if (visit) {
              agents.report(visit, asked, waitUntil);
            }
          });
        } else {
          const visit = agents.visit(asked, null);
          if (visit) {
            agents.report(visit, asked, waitUntil);
          }
        }
      }
      // An ordinary page: point agents to its Markdown, then let Nuxt render it.
      for (const [name, value] of Object.entries(agents.pageHeaders(asked))) {
        const existing = getResponseHeader(event, name);
        if (name === 'vary' && existing) {
          setResponseHeader(event, 'vary', `${existing}, Accept`);
        } else if (existing === undefined) {
          setResponseHeader(event, name, value);
        }
      }
      return;
    }

    const origin = siteOrigin(agents.config, url.origin);
    const answer = origin ? await agents.handle(asked, route, origin, waitUntil) : siteUrlMissing();
    const visit = agents.visit(asked, route, { status: answer.status, contentType: answer.headers.get('content-type'), contentLength: Number(answer.headers.get('content-length')) || null });
    if (visit) {
      agents.report(visit, asked, waitUntil);
    }
    return sendWebResponse(event, answer);
  });
}

/**
 * Nitro removes the app's baseURL from the path before middleware sees it;
 * the original address is still on the Node request.
 */
function fullUrl(event: H3Event): URL {
  const url = getRequestURL(event);
  const original = event.node?.req?.originalUrl ?? event.node?.req?.url;
  if (original && original.startsWith('/')) {
    const withBase = new URL(original, url.origin);
    url.pathname = withBase.pathname;
    url.search = withBase.search;
  }
  return url;
}
