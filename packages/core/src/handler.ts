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
import { resolveConfig, type AgentsConfig, type ResolvedConfig } from './config.js';
import {
  agentCard,
  aiCatalog,
  apiCatalog,
  contentSignal,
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
import { handleA2a, handleMcp } from './protocols.js';
import { resultsMarkdown, search } from './search.js';
import { INTERNAL_HEADER, Site } from './site.js';

/** What a request is for. `file` is one of the fixed addresses; `markdown` is a page as Markdown. */
export type AgentRoute = { kind: 'file'; name: string } | { kind: 'markdown'; path: string };

export interface Agents {
  config: ResolvedConfig;
  /** The route for a request agents should get an answer to from us, or null. */
  match(request: Request): AgentRoute | null;
  /** The answer. `origin` overrides the request's own (behind a proxy, say). */
  handle(request: Request, route: AgentRoute, origin?: string): Promise<Response>;
  /**
   * Headers for an ordinary HTML page response, so agents find its Markdown:
   * Link (rel="alternate", type text/markdown), Vary: Accept, Content-Signal.
   */
  pageHeaders(request: Request): Record<string, string>;
}

const TEXT = 'text/plain; charset=utf-8';
const MARKDOWN = 'text/markdown; charset=utf-8';

export function createAgents(input: AgentsConfig): Agents {
  const config = resolveConfig(input);

  /** Fixed addresses, by path, when their feature is on. */
  const files = new Map<string, boolean>([
    ['/llms.txt', config.llmsTxt],
    ['/llms-full.txt', config.llmsTxt],
    ['/sitemap.md', config.sitemapMd],
    ['/robots.txt', config.robots !== false],
    ['/license.xml', config.licence !== false],
    ['/.well-known/search', config.search],
    ['/.well-known/api-catalog', config.apiCatalog],
    ['/mcp', config.mcp],
    ['/mcp/server-card', config.mcp],
    ['/.well-known/ai-catalog.json', config.mcp],
    ['/a2a', config.a2a],
    ['/.well-known/agent-card.json', config.a2a],
    ['/.well-known/agent-skills/index.json', config.agentSkill],
  ]);

  function match(request: Request): AgentRoute | null {
    // The site fetching its own page to convert it: pass it through.
    if (request.headers.get(INTERNAL_HEADER)) {
      return null;
    }
    const url = new URL(request.url);
    const path = url.pathname;
    const posting = request.method === 'POST';
    if (!['GET', 'HEAD', 'POST'].includes(request.method)) {
      return null;
    }

    if (files.get(path)) {
      // Only the MCP server and A2A agent take POSTs.
      return posting && path !== '/mcp' && path !== '/a2a' ? null : { kind: 'file', name: path };
    }
    if (config.agentSkill && /^\/\.well-known\/agent-skills\/[a-z0-9-]+\/SKILL\.md$/.test(path)) {
      return posting ? null : { kind: 'file', name: '/.well-known/agent-skills/SKILL.md' };
    }
    if (posting || !config.markdown.enabled) {
      return null;
    }

    // A page as Markdown: /page.md, /page?format=md, or Accept: text/markdown.
    if (path.endsWith('.md')) {
      return { kind: 'markdown', path: path === '/index.md' ? '/' : path.slice(0, -3) };
    }
    const looksLikePage = !/\.[a-z0-9]+$/i.test(path) || path.endsWith('.html');
    const wantsMarkdown =
      url.searchParams.get('format') === 'md' || (request.headers.get('accept') ?? '').includes('text/markdown');
    return looksLikePage && wantsMarkdown ? { kind: 'markdown', path } : null;
  }

  async function handle(request: Request, route: AgentRoute, origin?: string): Promise<Response> {
    const site = new Site(config, origin ?? new URL(request.url).origin);
    const response = await answer(request, route, site);
    return request.method === 'HEAD' ? new Response(null, response) : response;
  }

  async function answer(request: Request, route: AgentRoute, site: Site): Promise<Response> {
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
        return searchResponse(request, site);
      case '/.well-known/api-catalog':
        return json(apiCatalog(config, o), 'application/linkset+json');
      case '/mcp':
        return handleMcp(request, site);
      case '/mcp/server-card':
        return json(mcpServerCard(config, o), 'application/mcp-server-card+json');
      case '/.well-known/ai-catalog.json':
        return json(aiCatalog(o));
      case '/a2a':
        return handleA2a(request, site);
      case '/.well-known/agent-card.json':
        return json(agentCard(config, o));
      case '/.well-known/agent-skills/index.json':
        return json(await skillsIndex(config, o));
      case '/.well-known/agent-skills/SKILL.md': {
        const expected = `/.well-known/agent-skills/${slug(new URL(o).hostname)}/SKILL.md`;
        return new URL(request.url).pathname === expected
          ? new Response(skillMarkdown(config, o), { headers: { 'content-type': MARKDOWN } })
          : new Response('Not found\n', { status: 404, headers: { 'content-type': TEXT } });
      }
      default:
        return new Response('Not found\n', { status: 404, headers: { 'content-type': TEXT } });
    }
  }

  /** /.well-known/search?q=… : Markdown, or JSON for Accept: application/json. */
  async function searchResponse(request: Request, site: Site): Promise<Response> {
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
    if ((request.headers.get('accept') ?? '').includes('application/json')) {
      return new Response(JSON.stringify({ query, results }, null, 2), {
        headers: { 'content-type': 'application/json; charset=utf-8', vary: 'Accept' },
      });
    }
    return new Response(resultsMarkdown(config.name, query, results, site.origin), {
      headers: { 'content-type': MARKDOWN, vary: 'Accept' },
    });
  }

  function pageHeaders(request: Request): Record<string, string> {
    const url = new URL(request.url);
    const origin = config.siteUrl ?? url.origin;
    const path = url.pathname;
    const headers: Record<string, string> = { ...signalHeader(config) };
    if (config.markdown.enabled) {
      const markdown = origin + (path === '/' ? '/index.md' : path.replace(/\/+$/, '') + '.md');
      headers.link = `<${markdown}>; rel="alternate"; type="text/markdown"`;
      headers.vary = 'Accept';
    }
    if (path === '/' && config.apiCatalog) {
      headers.link = [headers.link, `<${origin}/.well-known/api-catalog>; rel="api-catalog"`].filter(Boolean).join(', ');
    }
    return headers;
  }

  return { config, match, handle, pageHeaders };
}

function json(body: object, type = 'application/json'): Response {
  return new Response(JSON.stringify(body, null, 2), { headers: { 'content-type': `${type}; charset=utf-8` } });
}

/** Shared caches (a CDN, Vercel's edge) keep answers as long as we do; browsers don't. */
function cacheHeaders(config: ResolvedConfig): Record<string, string> {
  return { 'cache-control': `public, max-age=0, s-maxage=${config.cacheSeconds}, stale-while-revalidate=86400` };
}

function signalHeader(config: ResolvedConfig): Record<string, string> {
  const signal = contentSignal(config);
  return signal ? { 'content-signal': signal } : {};
}
