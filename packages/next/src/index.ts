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
import { ROUTE_PATH } from './shared.js';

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

  return async function proxy(request: NextRequest, event?: { waitUntil(promise: Promise<unknown>): void }): Promise<Response> {
    // Our own rewrite, when Next.js runs the proxy again for it: let it through.
    // (The route handler checks every request for itself.)
    const path = request.nextUrl.pathname;
    if (path === ROUTE_PATH || path.startsWith(ROUTE_PATH + '/')) {
      return NextResponse.next();
    }

    const route = router.match(request);
    // An AI agent's visit (only with `insights` set up), counted after the response. The
    // proxy can't see the page's response, so a page that turns out to be missing still counts.
    const visit = router.visit(request, route);
    if (visit) {
      router.report(visit, request, event?.waitUntil.bind(event));
    }

    if (route) {
      // nextUrl keeps Next.js's basePath (a site in a folder) and the query.
      const target = request.nextUrl.clone();
      target.pathname = ROUTE_PATH + path;
      return NextResponse.rewrite(target);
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
