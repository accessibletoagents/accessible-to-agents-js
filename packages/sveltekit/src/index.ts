/**
 * @accessibletoagents/sveltekit: Accessible to Agents for SvelteKit.
 *
 *   // src/hooks.server.ts
 *   import { agentsHandle } from '@accessibletoagents/sveltekit';
 *   import agentsConfig from '../agents.config';
 *   export const handle = agentsHandle(agentsConfig);
 *
 * Already have a handle hook? Combine them with SvelteKit's sequence():
 *
 *   import { sequence } from '@sveltejs/kit/hooks';
 *   export const handle = sequence(agentsHandle(agentsConfig), yourHandle);
 *
 * It answers what agents ask for (llms.txt, /page.md, Accept: text/markdown,
 * /mcp, /.well-known/…) and adds a Link header to every other page so agents
 * find its Markdown. Needs a server adapter (adapter-node, Vercel, …): pages
 * prerendered to static files never reach the hook.
 */
import { createAgents, siteOrigin, siteUrlMissing, type AgentsConfig } from '@accessibletoagents/core';

export { defineConfig, type AgentsConfig } from '@accessibletoagents/core';

/** The parts of SvelteKit's handle hook used here (SvelteKit 2 and later). */
interface HandleInput {
  event: { request: Request };
  resolve: (event: any) => Promise<Response>;
}

export function agentsHandle(config: AgentsConfig) {
  const agents = createAgents(config);

  return async function handle({ event, resolve }: HandleInput): Promise<Response> {
    const { request } = event;
    const route = agents.match(request);
    if (route) {
      const origin = siteOrigin(agents.config, new URL(request.url).origin);
      return origin ? agents.handle(request, route, origin) : siteUrlMissing();
    }

    // An ordinary page: point agents to its Markdown.
    const response = await resolve(event);
    if (!(response.headers.get('content-type') ?? '').includes('text/html')) {
      return response;
    }
    // A copy, because some responses' headers can't be changed. The body passes straight through.
    const page = new Response(response.body, response);
    for (const [name, value] of Object.entries(agents.pageHeaders(request))) {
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
