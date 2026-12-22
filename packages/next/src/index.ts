/**
 * @accessibletoagents/next: Accessible to Agents for Next.js.
 *
 * Three files in your app:
 *
 *   agents.config.ts
 *     import { defineConfig } from '@accessibletoagents/next';
 *     export default defineConfig({ name: 'Harbour Bakery', siteUrl: 'https://harbourbakery.com' });
 *
 *   proxy.ts (middleware.ts before Next.js 16)
 *     import { agentsProxy } from '@accessibletoagents/next';
 *     import agentsConfig from './agents.config';
 *     export const proxy = agentsProxy(agentsConfig);
 *     export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
 *
 *   app/accessible-to-agents/[[...path]]/route.ts
 *     import { agentsRoute } from '@accessibletoagents/next';
 *     import config from '../../../agents.config';
 *     export const { GET, POST, HEAD } = agentsRoute(config);
 *
 * The proxy sends what agents ask for (llms.txt, /page.md, Accept:
 * text/markdown, /mcp, /.well-known/…) to that route, and adds a Link header
 * to every other page so agents find its Markdown version.
 */
import { createAgents, type AgentRoute, type AgentsConfig, type Agents } from '@accessibletoagents/core';
import { NextResponse, type NextRequest } from 'next/server.js';

export { defineConfig, type AgentsConfig } from '@accessibletoagents/core';

/** Where the proxy sends agents' requests: the folder of the route handler. */
export const ROUTE_PATH = '/accessible-to-agents';

/** Carries the route (as JSON) from the proxy to the route handler. */
const ROUTE_HEADER = 'x-accessible-to-agents-route';

// One instance per config, shared by the proxy and the route in this process.
const instances = new WeakMap<AgentsConfig, Agents>();
function agentsFor(config: AgentsConfig): Agents {
  let agents = instances.get(config);
  if (!agents) {
    agents = createAgents(config);
    instances.set(config, agents);
  }
  return agents;
}

/** Your own proxy, if you have one: it runs for every request that isn't for agents. */
type YourProxy = (request: NextRequest) => Response | NextResponse | undefined | null | Promise<Response | NextResponse | undefined | null>;

/**
 * The proxy (middleware.ts before Next.js 16). If you already have a proxy,
 * pass it in: it runs for every request that isn't for agents, and agents'
 * headers are added to its response.
 *
 *   export const proxy = agentsProxy(config, yourProxy);
 */
export function agentsProxy(config: AgentsConfig, yourProxy?: YourProxy) {
  const agents = agentsFor(config);

  return async function proxy(request: NextRequest): Promise<Response> {
    // The route folder is only reached through the proxy's own rewrites.
    const path = request.nextUrl.pathname;
    if (path === ROUTE_PATH || path.startsWith(ROUTE_PATH + '/')) {
      return new NextResponse('Not found\n', { status: 404 });
    }

    const route = agents.match(request);
    if (route) {
      const headers = new Headers(request.headers);
      headers.set(ROUTE_HEADER, JSON.stringify(route));
      const target = new URL(ROUTE_PATH + path, request.url);
      target.search = request.nextUrl.search;
      return NextResponse.rewrite(target, { request: { headers } });
    }

    const response = (await yourProxy?.(request)) ?? NextResponse.next();
    for (const [name, value] of Object.entries(agents.pageHeaders(request))) {
      if (name === 'vary' && response.headers.get('vary')) {
        response.headers.set('vary', `${response.headers.get('vary')}, Accept`);
      } else if (!response.headers.has(name)) {
        response.headers.set(name, value);
      }
    }
    return response;
  };
}

/**
 * The route handler, for app/accessible-to-agents/[[...path]]/route.ts.
 * It answers only requests the proxy sent it.
 */
export function agentsRoute(config: AgentsConfig) {
  const agents = agentsFor(config);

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

/**
 * For your root layout's metadata, so each page's HTML points to its
 * Markdown version too (the proxy already sends it as a Link header):
 *
 *   export const metadata = { alternates: markdownAlternate('/') };
 *
 * or in generateMetadata for a page at `path`.
 */
export function markdownAlternate(path: string): { types: Record<string, string> } {
  const markdown = path === '/' ? '/index.md' : path.replace(/\/+$/, '') + '.md';
  return { types: { 'text/markdown': markdown } };
}
