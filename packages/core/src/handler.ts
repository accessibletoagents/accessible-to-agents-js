/**
 * Answering agents, with web-standard Request and Response, so any
 * framework can use it.
 *
 *   const agents = createAgents(config);
 *   const route = agents.match(request);   // null: not for agents
 *   if (route) return agents.handle(request, route);
 *
 * Framework packages (like @accessibletoagents/next) call match() early
 * (in Next.js, in proxy.ts) and pass the request on to handle().
 */
import type { AgentsConfig, ResolvedConfig } from './config.js';
import {
  agentCard,
  aiCatalog,
  apiCatalog,
  licenceXml,
  llmsFullTxt,
  llmsTxt,
  mcpServerCard,
  robotsTxt,
  sitemapMarkdown,
  skillMarkdown,
  skillsIndex,
  slug,
} from './discovery.js';
import { estimateTokens } from './markdown.js';
import { handleA2a, handleMcp, type QueryNote } from './protocols.js';
import { queryVisit } from './visits.js';
import { resultsMarkdown, search } from './search.js';
import { createRouter, localPath, signalHeader, type AgentRoute, type Router } from './router.js';
import { Site } from './site.js';

export type { AgentRoute } from './router.js';

/** The router (match, pageHeaders) plus the answers. */
export interface Agents extends Router {
  /**
   * The answer. `origin` overrides the request's own (behind a proxy, say).
   * Questions agents ask (search, MCP, A2A) are counted for Insights after
   * the response: pass the platform's `waitUntil` when there is one.
   */
  handle(request: Request, route: AgentRoute, origin?: string, waitUntil?: (promise: Promise<unknown>) => void): Promise<Response>;
}

const TEXT = 'text/plain; charset=utf-8';
const MARKDOWN = 'text/markdown; charset=utf-8';

export function createAgents(input: AgentsConfig): Agents {
  const router = createRouter(input);
  const config = router.config;

  async function handle(request: Request, route: AgentRoute, origin?: string, waitUntil?: (promise: Promise<unknown>) => void): Promise<Response> {
    const site = new Site(config, origin ?? new URL(request.url).origin);
    // Each question an agent asks, counted after the response.
    const note: QueryNote = (query) => {
      const visit = queryVisit(config, request, route.kind === 'file' ? route.name : '/', query);
      if (visit) {
        router.report(visit, request, waitUntil);
      }
    };
    const response = await answer(request, route, site, note);
    return request.method === 'HEAD' ? new Response(null, response) : response;
  }

  async function answer(request: Request, route: AgentRoute, site: Site, note: QueryNote): Promise<Response> {
    const o = site.origin;
    const cached = cacheHeaders(config);

    if (route.kind === 'markdown') {
      const page = await site.page(route.path);
      if (!page) {
        return new Response(`# Not found\n\nThere’s no page at ${o}${route.path}. Every page is listed at ${o}/sitemap.md.\n`, {
          status: 404,
          headers: { 'content-type': MARKDOWN },
        });
      }
      return new Response(page.markdown, {
        headers: {
          'content-type': MARKDOWN,
          vary: 'Accept',
          'x-markdown-tokens': String(estimateTokens(page.markdown)),
          // Its size, so Insights can show what agents saved by reading Markdown.
          'content-length': String(new TextEncoder().encode(page.markdown).length),
          // The same header the WordPress plugin sends, so checkers can tell who made the Markdown.
          'x-accessible-to-agents': 'md',
          link: `<${page.url}>; rel="canonical"`,
          ...signalHeader(config),
          ...cached,
        },
      });
    }

    switch (route.name) {
      case '/llms.txt':
        return new Response(llmsTxt(config, o, await site.documents()), { headers: { 'content-type': TEXT, ...cached } });
      case '/llms-full.txt':
        return new Response(llmsFullTxt(config, await site.documents()), { headers: { 'content-type': TEXT, ...cached } });
      case '/sitemap.md':
        return new Response(sitemapMarkdown(config, await site.documents()), { headers: { 'content-type': MARKDOWN, ...cached } });
      case '/robots.txt':
        return new Response(robotsTxt(config, o), { headers: { 'content-type': TEXT, ...cached } });
      case '/license.xml':
        return new Response(licenceXml(config), { headers: { 'content-type': 'application/rsl+xml; charset=utf-8', ...cached } });
      case '/.well-known/search':
        return searchResponse(request, site, note);
      case '/.well-known/api-catalog':
        return json(apiCatalog(config, o), 'application/linkset+json');
      case '/mcp':
        return handleMcp(request, site, note);
      case '/mcp/server-card':
        return json(mcpServerCard(config, o), 'application/mcp-server-card+json');
      case '/.well-known/ai-catalog.json':
        return json(aiCatalog(o));
      case '/a2a':
        return handleA2a(request, site, note);
      case '/.well-known/agent-card.json':
        return json(agentCard(config, o));
      case '/.well-known/agent-skills/index.json':
        return json(await skillsIndex(config, o));
      case '/.well-known/agent-skills/SKILL.md': {
        const expected = `/.well-known/agent-skills/${slug(new URL(o).hostname)}/SKILL.md`;
        return localPath(new URL(request.url).pathname, config.basePath) === expected
          ? new Response(skillMarkdown(config, o), { headers: { 'content-type': MARKDOWN } })
          : new Response('Not found\n', { status: 404, headers: { 'content-type': TEXT } });
      }
      default:
        return new Response('Not found\n', { status: 404, headers: { 'content-type': TEXT } });
    }
  }

  /** /.well-known/search?q=… : Markdown, or JSON for Accept: application/json. */
  async function searchResponse(request: Request, site: Site, note: QueryNote): Promise<Response> {
    const url = new URL(request.url);
    const query = (url.searchParams.get('q') ?? url.searchParams.get('query') ?? '').trim().slice(0, 200);
    if (query === '') {
      return new Response(`# Search ${config.name}\n\nAdd your question: ${site.origin}/.well-known/search?q=your+question\n`, {
        status: 400,
        headers: { 'content-type': MARKDOWN },
      });
    }
    const limit = Math.min(10, Math.max(1, Number(url.searchParams.get('limit')) || 5));
    const results = search(await site.documents(), query, limit);
    note({ source: 'search', tool: 'search', text: query, results: results.length });
    if ((request.headers.get('accept') ?? '').includes('application/json')) {
      return new Response(JSON.stringify({ query, results }, null, 2), {
        headers: { 'content-type': 'application/json; charset=utf-8', vary: 'Accept' },
      });
    }
    return new Response(resultsMarkdown(config.name, query, results, site.origin), {
      headers: { 'content-type': MARKDOWN, vary: 'Accept' },
    });
  }

  return { ...router, handle };
}

function json(body: object, type = 'application/json'): Response {
  return new Response(JSON.stringify(body, null, 2), { headers: { 'content-type': `${type}; charset=utf-8` } });
}

/** Shared caches (a CDN, Vercel's edge) keep answers as long as we do; browsers don't. */
function cacheHeaders(config: ResolvedConfig): Record<string, string> {
  return { 'cache-control': `public, max-age=0, s-maxage=${config.cacheSeconds}, stale-while-revalidate=86400` };
}
