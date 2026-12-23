/**
 * Which requests are for agents, and the headers that point agents from a
 * page to its Markdown. Kept apart from the rest of the package (no Markdown
 * converter here) so it stays small enough for edge runtimes, such as
 * Next.js middleware before version 16.
 *
 *   import { createRouter } from '@accessibletoagents/core/router';
 */
import { resolveConfig, type AgentsConfig, type ResolvedConfig } from './config.js';
import { contentSignal } from './discovery.js';
import { reportVisit, runAfterResponse, visitFor, type Visit, type VisitResponse } from './visits.js';

export type { Visit, VisitResponse, VisitCategory, VisitFormat, VisitQuery } from './visits.js';

export { defineConfig, type AgentsConfig } from './config.js';

/** Sent when the site fetches its own pages, so those requests pass straight through. */
export const INTERNAL_HEADER = 'x-accessible-to-agents';

/** What a request is for. `file` is one of the fixed addresses; `markdown` is a page as Markdown. */
export type AgentRoute = { kind: 'file'; name: string } | { kind: 'markdown'; path: string };

export interface Router {
  config: ResolvedConfig;
  /** The route for a request agents should get an answer to from us, or null. */
  match(request: Request): AgentRoute | null;
  /**
   * Headers for an ordinary HTML page response, so agents find its Markdown:
   * Link (rel="alternate", type text/markdown), Vary: Accept, Content-Signal.
   */
  pageHeaders(request: Request): Record<string, string>;
  /**
   * The AI agent visit this request counts as, or null (people's ordinary
   * visits, files, or Insights not set up). `route` is what match() returned.
   * Give `response` when it's known, so only pages that loaded count.
   */
  visit(request: Request, route: AgentRoute | null, response?: VisitResponse): Visit | null;
  /**
   * Hands the visit to `insights.onVisit` and sends it to Insights, after
   * the response: pass the platform's `waitUntil` when the framework has one.
   * Never throws. `ip`, where the framework knows the visitor's address
   * better than the headers do, is used only to check a bot's published IP
   * ranges: it's never sent or kept.
   */
  report(visit: Visit, request: Request, waitUntil?: (promise: Promise<unknown>) => void, ip?: string | null): void;
}

/**
 * A path as the site sees it, without the folder the site is in:
 * localPath('/shop/menu.md', '/shop') is '/menu.md'. Paths outside the
 * folder come back unchanged.
 */
export function localPath(pathname: string, basePath: string): string {
  if (basePath === '' || !(pathname === basePath || pathname.startsWith(basePath + '/'))) {
    return pathname;
  }
  return pathname.slice(basePath.length) || '/';
}

export function createRouter(input: AgentsConfig): Router {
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
    const path = localPath(url.pathname, config.basePath);
    if (config.basePath !== '' && path === url.pathname) {
      return null; // Outside the folder the site is in.
    }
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

  function pageHeaders(request: Request): Record<string, string> {
    const url = new URL(request.url);
    const origin = config.siteUrl ?? url.origin;
    const path = localPath(url.pathname, config.basePath);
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

  function visit(request: Request, route: AgentRoute | null, response?: VisitResponse): Visit | null {
    if (!config.insights.enabled || request.headers.get(INTERNAL_HEADER)) {
      return null;
    }
    const url = new URL(request.url);
    const path = localPath(url.pathname, config.basePath);
    if (config.basePath !== '' && path === url.pathname) {
      return null; // Outside the folder the site is in.
    }
    return visitFor(config, request, route, path, response);
  }

  function report(found: Visit, request: Request, waitUntil?: (promise: Promise<unknown>) => void, ip?: string | null): void {
    const site = config.siteUrl ? new URL(config.siteUrl).host : new URL(request.url).host;
    runAfterResponse(reportVisit(config, found, request, site, ip), waitUntil);
  }

  return { config, match, pageHeaders, visit, report };
}

export function signalHeader(config: ResolvedConfig): Record<string, string> {
  const signal = contentSignal(config);
  return signal ? { 'content-signal': signal } : {};
}
