/**
 * @accessibletoagents/next: Accessible to Agents for Next.js.
 *
 * Three files in your app:
 *
 *   agents.config.ts
 *     import { defineConfig } from '@accessibletoagents/next';
 *     export default defineConfig({ name: 'Harbour Bakery', siteUrl: 'https://harbourbakery.com' });
 *
 *   proxy.ts (Next.js 16), or middleware.ts exporting `middleware` (14 and 15)
 *     import { agentsProxy } from '@accessibletoagents/next';
 *     import agentsConfig from './agents.config';
 *     export const proxy = agentsProxy(agentsConfig);
 *     export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
 *
 *   app/accessible-to-agents/[[...path]]/route.ts
 *     import { agentsRoute } from '@accessibletoagents/next/route';
 *     import agentsConfig from '../../../agents.config';
 *     export const { GET, POST, HEAD } = agentsRoute(agentsConfig);
 *
 * The proxy sends what agents ask for (llms.txt, /page.md, Accept:
 * text/markdown, /mcp, /.well-known/…) to that route, and adds a Link header
 * to every other page so agents find its Markdown version.
 *
 * This file is only the proxy's side, kept small: before Next.js 16,
 * middleware runs in the Edge runtime. The Markdown converter and everything
 * that answers agents is in the route handler (./route.ts).
 */
import { createRouter, type AgentsConfig } from '@accessibletoagents/core/router';
import { NextResponse, type NextRequest } from 'next/server.js';
import { ROUTE_HEADER, ROUTE_PATH } from './shared.js';

export { defineConfig, type AgentsConfig } from '@accessibletoagents/core/router';
export { ROUTE_PATH } from './shared.js';

/** Your own proxy, if you have one: it runs for every request that isn't for agents. */
type YourProxy = (request: NextRequest) => Response | NextResponse | undefined | null | Promise<Response | NextResponse | undefined | null>;

/**
 * The proxy (middleware before Next.js 16). If you already have a proxy,
 * pass it in: it runs for every request that isn't for agents, and agents'
 * headers are added to its response.
 *
 *   export const proxy = agentsProxy(config, yourProxy);
 */
export function agentsProxy(config: AgentsConfig, yourProxy?: YourProxy) {
  const router = createRouter(config);

  return async function proxy(request: NextRequest): Promise<Response> {
    // The route folder is only reached through the proxy's own rewrites.
    const path = request.nextUrl.pathname;
    if (path === ROUTE_PATH || path.startsWith(ROUTE_PATH + '/')) {
      return new NextResponse('Not found\n', { status: 404 });
    }

    const route = router.match(request);
    if (route) {
      const headers = new Headers(request.headers);
      headers.set(ROUTE_HEADER, JSON.stringify(route));
      const target = new URL(ROUTE_PATH + path, request.url);
      target.search = request.nextUrl.search;
      return NextResponse.rewrite(target, { request: { headers } });
    }

    const response = (await yourProxy?.(request)) ?? NextResponse.next();
    for (const [name, value] of Object.entries(router.pageHeaders(request))) {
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
