/**
 * The route handler, for app/accessible-to-agents/[[...path]]/route.ts:
 *
 *   import { agentsRoute } from '@accessibletoagents/next/route';
 *   import agentsConfig from '../../../agents.config';
 *   export const { GET, POST, HEAD } = agentsRoute(agentsConfig);
 *
 * It answers only requests the proxy sent it, and runs in Node.js.
 */
import { createAgents, type AgentRoute, type AgentsConfig, type Agents } from '@accessibletoagents/core';
import { ROUTE_HEADER, ROUTE_PATH } from './shared.js';

export function agentsRoute(config: AgentsConfig) {
  const agents = createAgents(config);

  async function handler(request: Request): Promise<Response> {
    let route: AgentRoute;
    try {
      route = JSON.parse(request.headers.get(ROUTE_HEADER) ?? '') as AgentRoute;
    } catch {
      return new Response('Not found\n', { status: 404 });
    }

    // Answer as if at the address the agent asked for, not the route folder.
    const url = new URL(request.url);
    url.pathname = url.pathname.slice(ROUTE_PATH.length) || '/';
    const body = request.method === 'POST' ? await request.text() : undefined;
    const original = new Request(url, { method: request.method, headers: request.headers, body });

    const origin = siteOrigin(agents, url.origin);
    if (!origin) {
      return new Response(
        'Accessible to Agents: set siteUrl in agents.config (your site’s public address, e.g. https://example.com).\n',
        { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' } },
      );
    }
    return agents.handle(original, route, origin);
  }

  return { GET: handler, POST: handler, HEAD: handler };
}

/**
 * The site's own address, which its pages are fetched from to make their
 * Markdown. Never taken from the request in production: a request's Host
 * header can say anything, and the server would fetch from it.
 */
function siteOrigin(agents: Agents, requestOrigin: string): string | null {
  if (agents.config.siteUrl) {
    return agents.config.siteUrl;
  }
  if (process.env.NODE_ENV !== 'production') {
    return requestOrigin;
  }
  // On Vercel, the production address it gives every deployment.
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return vercel ? `https://${vercel}` : null;
}
