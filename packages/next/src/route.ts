/**
 * The route handler, for app/accessible-to-agents/[[...path]]/route.ts:
 *
 *   import { agentsRoute } from '@accessibletoagents/next/route';
 *   import agentsConfig from '../../../agents.config';
 *   export const { GET, POST, HEAD } = agentsRoute(agentsConfig);
 *
 * The proxy sends agents' requests here; it runs in Node.js.
 */
import { createAgents, siteOrigin, siteUrlMissing, type AgentsConfig } from '@accessibletoagents/core';
import { ROUTE_PATH } from './shared.js';

export function agentsRoute(config: AgentsConfig) {
  const agents = createAgents(config);

  async function handler(request: Request): Promise<Response> {
    // The address the agent asked for, without the route folder the proxy
    // rewrote it to. (With a basePath it comes after it: /shop/accessible-to-agents/menu.md.)
    const url = new URL(request.url);
    url.pathname = url.pathname.replace(new RegExp(`${ROUTE_PATH}(?=/|$)`), '') || '/';
    // Next.js may give the route its address without the basePath: put the site's folder back.
    const folder = agents.config.basePath;
    if (folder && url.pathname !== folder && !url.pathname.startsWith(folder + '/')) {
      url.pathname = folder + (url.pathname === '/' ? '' : url.pathname);
    }
    const body = request.method === 'POST' ? await request.text() : undefined;
    const original = new Request(url, { method: request.method, headers: request.headers, body });

    // Decide for itself, as the proxy did: nothing passed along is trusted, so
    // a request straight to this folder gets no more than the address itself would.
    const route = agents.match(original);
    if (!route) {
      return new Response('Not found\n', { status: 404 });
    }

    const origin = siteOrigin(agents.config, url.origin);
    if (!origin) {
      return siteUrlMissing();
    }
    return agents.handle(original, route, origin);
  }

  return { GET: handler, POST: handler, HEAD: handler };
}
