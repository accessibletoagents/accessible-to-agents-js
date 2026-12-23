/**
 * Counting AI agents' visits, the same way the WordPress plugin does:
 *
 *  - a known AI bot reading a page (HTML), its Markdown, or a text file;
 *  - any other client fetching Markdown or a text file (named by the first
 *    word of its User-Agent, e.g. "curl", never the full header);
 *  - a person arriving from an AI assistant (ChatGPT, Perplexity…), when
 *    `insights.referrals` is on.
 *
 * Each one becomes a Visit, handed to `insights.onVisit` and, with
 * `insights.key`, sent to Accessible to Agents Insights. People's ordinary
 * visits are never counted or sent. No IP address or full User-Agent is
 * ever part of a Visit.
 *
 * No Node.js APIs here: this runs in edge runtimes (Next.js middleware).
 */
import type { ResolvedConfig } from './config.js';
import { detectBot, type BotCategory } from './bots.js';
import { detectReferrer } from './referrers.js';

export type VisitCategory = BotCategory | 'agent' | 'referral';
export type VisitFormat = 'md' | 'html' | 'txt';

export interface Visit {
  /** The bot's name (GPTBot), a client's first User-Agent word (curl), or the assistant that sent a person (ChatGPT). */
  agent: string;
  /** training, search or user for known bots; agent for other clients; referral for people sent by an assistant. */
  category: VisitCategory;
  /** The page's path, without the query string or the folder the site is in. */
  path: string;
  /** What was served: the HTML page, its Markdown, or a text file (llms.txt, robots.txt). */
  format: VisitFormat;
}

/** What the response turned out to be, when the framework knows it. Leave out to count without checking. */
export interface VisitResponse {
  status: number;
  contentType: string | null;
}

/** Where `insights.key` sends visits. */
export const INSIGHTS_ENDPOINT = 'https://insights.accessibletoagents.com/v1/visits';

const MAX_PATH = 140;
const MAX_AGENT = 32;
const SEND_TIMEOUT_MS = 2000;

/** Text files an agent reads (counted as "txt"); the rest of the fixed addresses are answers, not reading. */
const TEXT_FILES = new Set(['/llms.txt', '/llms-full.txt', '/robots.txt', '/sitemap.md']);

/**
 * The visit a request counts as, or null.
 *
 * @param route     What the router matched: a page's Markdown, a fixed file, or null for an ordinary page.
 * @param path      The page's path as the site sees it (no folder).
 * @param response  When known: only successful HTML pages count as "html" visits.
 */
export function visitFor(
  config: ResolvedConfig,
  request: Request,
  route: { kind: 'file'; name: string } | { kind: 'markdown'; path: string } | null,
  path: string,
  response?: VisitResponse,
): Visit | null {
  if (!config.insights.enabled || !['GET', 'HEAD'].includes(request.method)) {
    return null;
  }
  const userAgent = request.headers.get('user-agent') ?? '';
  const bot = detectBot(userAgent);
  const cleanPath = path.slice(0, MAX_PATH) || '/';

  if (route) {
    if (route.kind === 'file' && !TEXT_FILES.has(route.name)) {
      return null; // MCP, A2A, search and the JSON files are answers, not pages read.
    }
    if (route.kind === 'file' && route.name === '/robots.txt' && !bot) {
      return null; // Every crawler reads robots.txt: only AI bots' reads are interesting.
    }
    if (response && response.status >= 400) {
      return null;
    }
    const format: VisitFormat = route.kind === 'markdown' || route.name === '/sitemap.md' ? 'md' : 'txt';
    return bot
      ? { agent: bot.name, category: bot.category, path: cleanPath, format }
      : { agent: otherAgentName(userAgent), category: 'agent', path: cleanPath, format };
  }

  // An ordinary page. Skip what isn't a page view: files, prefetches and Next.js's client-side navigations.
  if (!looksLikePage(path) || isBackgroundRequest(request)) {
    return null;
  }
  if (response && (response.status >= 400 || !(response.contentType ?? '').includes('text/html'))) {
    return null;
  }
  if (bot) {
    return { agent: bot.name, category: bot.category, path: cleanPath, format: 'html' };
  }
  if (!config.insights.referrals) {
    return null;
  }
  const url = new URL(request.url);
  const source = detectReferrer(request.headers.get('referer') ?? '', url.searchParams.get('utm_source') ?? '');
  return source ? { agent: source, category: 'referral', path: cleanPath, format: 'html' } : null;
}

/**
 * Hands a visit to `insights.onVisit` and sends it to Insights when there's a
 * key. Never throws and never takes long (2 seconds at most): call it after
 * the response is on its way, with `waitUntil` where the platform has one.
 */
export async function reportVisit(config: ResolvedConfig, visit: Visit, request: Request, site: string): Promise<void> {
  const { onVisit, key, endpoint } = config.insights;
  if (onVisit) {
    try {
      await onVisit(visit, request);
    } catch {
      // A problem in the site's own callback must not break the page.
    }
  }
  if (key) {
    await sendVisit(endpoint, key, site, visit);
  }
}

/** Over the plan's daily limit: Insights says until when, and nothing is sent until then. */
const pausedUntil = new Map<string, number>();

async function sendVisit(endpoint: string, key: string, site: string, visit: Visit): Promise<void> {
  const paused = pausedUntil.get(key);
  if (paused !== undefined && Date.now() < paused) {
    return;
  }
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ site, visits: [visit] }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (response.status === 429) {
      const body = (await response.json().catch(() => ({}))) as { until?: string };
      const until = body.until ? Date.parse(body.until) : NaN;
      pausedUntil.set(key, Number.isFinite(until) ? until : Date.now() + 60 * 60 * 1000);
    }
  } catch {
    // Insights being unreachable never affects the site.
  }
}

/** For tests: forget any pause after "limit reached". */
export function clearInsightsPause(): void {
  pausedUntil.clear();
}

/**
 * Keeps a promise running after the response has gone, where the platform
 * allows it: `waitUntil` from the framework when given, else Vercel's and
 * Netlify's own request context. Elsewhere (a Node.js server) the promise
 * simply carries on.
 */
export function runAfterResponse(promise: Promise<void>, waitUntil?: (promise: Promise<unknown>) => void): void {
  const keep = waitUntil ?? platformWaitUntil();
  if (keep) {
    try {
      keep(promise);
      return;
    } catch {
      // Fall through: the promise still runs.
    }
  }
  void promise;
}

function platformWaitUntil(): ((promise: Promise<unknown>) => void) | undefined {
  const globals = globalThis as Record<string | symbol, unknown>;
  // Vercel (the same context @vercel/functions reads).
  const vercel = globals[Symbol.for('@vercel/request-context')] as { get?: () => { waitUntil?: (p: Promise<unknown>) => void } } | undefined;
  const vercelWait = vercel?.get?.()?.waitUntil;
  if (vercelWait) {
    return vercelWait;
  }
  // Netlify.
  const netlify = globals.Netlify as { context?: { waitUntil?: (p: Promise<unknown>) => void } } | undefined;
  return netlify?.context?.waitUntil?.bind(netlify.context);
}

/**
 * A client that isn't a known AI bot: the first word of its User-Agent
 * ("curl/8.5.0" → "curl"), so scripts and tools are told apart. Browser-style
 * User-Agents ("Mozilla/5.0 …") say nothing useful: "Other agent".
 */
function otherAgentName(userAgent: string): string {
  const match = /^([A-Za-z][A-Za-z0-9._-]{1,30})\//.exec(userAgent);
  return match && match[1] !== 'Mozilla' ? match[1].slice(0, MAX_AGENT) : 'Other agent';
}

function looksLikePage(path: string): boolean {
  return !/\.[a-z0-9]+$/i.test(path) || path.endsWith('.html');
}

/** Prefetches and Next.js's client-side navigations (RSC requests): not someone reading a page. */
function isBackgroundRequest(request: Request): boolean {
  const headers = request.headers;
  const purpose = headers.get('purpose') ?? headers.get('sec-purpose') ?? '';
  return (
    purpose.includes('prefetch') ||
    headers.has('next-router-prefetch') ||
    headers.has('rsc') ||
    headers.get('x-middleware-prefetch') !== null
  );
}
