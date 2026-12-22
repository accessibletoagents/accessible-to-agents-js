/**
 * @accessibletoagents/astro: Accessible to Agents for Astro.
 *
 *   // src/middleware.ts
 *   import { agentsMiddleware } from '@accessibletoagents/astro';
 *   import agentsConfig from '../agents.config';
 *   export const onRequest = agentsMiddleware(agentsConfig);
 *
 * Already have middleware? Combine them with Astro's sequence():
 *
 *   export const onRequest = sequence(agentsMiddleware(agentsConfig), yourMiddleware);
 *
 * It answers what agents ask for (llms.txt, /page.md, Accept: text/markdown,
 * /mcp, /.well-known/…) and adds a Link header to every other page so agents
 * find its Markdown. Middleware runs on requests only for pages rendered on
 * demand, so the site needs an adapter and output: 'server'.
 */
import { createAgents, siteOrigin, siteUrlMissing, type AgentsConfig } from '@accessibletoagents/core';

export { defineConfig, type AgentsConfig } from '@accessibletoagents/core';

/** The parts of Astro's middleware context used here (Astro 4 and later). */
interface Context {
  request: Request;
}
type Next = () => Promise<Response>;

export function agentsMiddleware(config: AgentsConfig) {
  const agents = createAgents(config);

  return async function onRequest(context: Context, next: Next): Promise<Response> {
    const { request } = context;
    const route = agents.match(request);
    if (route) {
      const origin = siteOrigin(agents.config, new URL(request.url).origin);
      return origin ? agents.handle(request, route, origin) : siteUrlMissing();
    }

    // An ordinary page: point agents to its Markdown.
    const response = await next();
    const headers = agents.pageHeaders(request);
    if (!(response.headers.get('content-type') ?? '').includes('text/html')) {
      return response;
    }
    // A copy, because some responses' headers can't be changed. The body passes straight through.
    const page = new Response(response.body, response);
    for (const [name, value] of Object.entries(headers)) {
      const existing = page.headers.get(name);
      if (name === 'vary' && existing) {
        page.headers.set('vary', `${existing}, Accept`);
      } else if (existing === null) {
        page.headers.set(name, value);
      }
    }
    return page;
  };
}
