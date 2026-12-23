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
import { detectBot, type AiBot, type BotCategory } from './bots.js';
import { ipInRanges } from './ip.js';
import { detectReferrer } from './referrers.js';

export type VisitCategory = BotCategory | 'agent' | 'referral';
/** md, html and txt are reads; api is a question asked through search, MCP or A2A. */
export type VisitFormat = 'md' | 'html' | 'txt' | 'api';

/** A question an agent asked the site: through /.well-known/search, an MCP tool, or the A2A agent. */
export interface VisitQuery {
  source: 'search' | 'mcp' | 'a2a';
  /** The MCP tool (search, get-page, list-pages); "search" or "message" otherwise. */
  tool: string;
  /** What was asked, with email addresses and long numbers masked. Empty for list-pages. */
  text: string;
  /** How many results it found (0: nothing). */
  results: number;
}

export interface Visit {
  /** The bot's name (GPTBot), a client's first User-Agent word (curl), or the assistant that sent a person (ChatGPT). */
  agent: string;
  /** training, search or user for known bots; agent for other clients; referral for people sent by an assistant. */
  category: VisitCategory;
  /** The page's path, without the query string or the folder the site is in. */
  path: string;
  /** What was served: the HTML page, its Markdown, or a text file (llms.txt, robots.txt). */
  format: VisitFormat;
  /** The response's HTTP status, when known (404s are counted too: agents asking for missing pages). */
  status?: number;
  /** The size of what was sent, in bytes, when known. */
  bytes?: number;
  /** "blocked": a crawler read a page your robots.txt tells it not to. */
  robots?: 'blocked';
  /** Whether the visit came from the bot's published IP ranges (checked on your server; the address is never sent). Absent when the bot publishes none. */
  verified?: boolean;
  /** The visitor's country (two letters), when your host adds it (Cloudflare, Vercel, CloudFront). */
  country?: string;
  /** For format "api": what was asked. */
  query?: VisitQuery;
}

/** What the response turned out to be, when the framework knows it. Leave out to count without checking. */
export interface VisitResponse {
  status: number;
  contentType: string | null;
  /** The body's size in bytes, when the framework knows it. */
  contentLength?: number | null;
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
  const details = visitDetails(config, request, bot, cleanPath, response);

  if (route) {
    if (route.kind === 'file' && !TEXT_FILES.has(route.name)) {
      return null; // MCP, A2A, search and the JSON files are answers, not pages read (questions are counted by handle()).
    }
    if (route.kind === 'file' && route.name === '/robots.txt' && (!bot || bot.category === 'search-engine')) {
      return null; // Every crawler reads robots.txt: only AI bots' reads are interesting.
    }
    const format: VisitFormat = route.kind === 'markdown' || route.name === '/sitemap.md' ? 'md' : 'txt';
    return bot
      ? { agent: bot.name, category: bot.category, path: cleanPath, format, ...details }
      : { agent: otherAgentName(userAgent), category: 'agent', path: cleanPath, format, ...details };
  }

  // An ordinary page. Skip what isn't a page view: files, prefetches and Next.js's client-side navigations.
  if (!looksLikePage(path) || isBackgroundRequest(request)) {
    return null;
  }
  // A page that loaded counts when it's HTML; one that failed (a 404) counts whatever it is, so missing pages show.
  if (response && response.status < 400 && !(response.contentType ?? '').includes('text/html')) {
    return null;
  }
  if (bot) {
    return { agent: bot.name, category: bot.category, path: cleanPath, format: 'html', ...details };
  }
  if (!config.insights.referrals) {
    return null;
  }
  const url = new URL(request.url);
  const source = detectReferrer(request.headers.get('referer') ?? '', url.searchParams.get('utm_source') ?? '');
  return source ? { agent: source, category: 'referral', path: cleanPath, format: 'html', ...details } : null;
}

/** The visit's extra details: status, size, robots.txt, country. */
function visitDetails(config: ResolvedConfig, request: Request, bot: AiBot | null, path: string, response?: VisitResponse): Partial<Visit> {
  const details: Partial<Visit> = {};
  if (response) {
    details.status = response.status;
    if (response.contentLength != null && response.contentLength >= 0) {
      details.bytes = Math.round(response.contentLength);
    }
  }
  if (bot && blockedByRobots(config, bot, path)) {
    details.robots = 'blocked';
  }
  const country = countryOf(request);
  if (country) {
    details.country = country;
  }
  return details;
}

/** Whether the robots.txt this package writes tells the bot not to read the path. */
export function blockedByRobots(config: ResolvedConfig, bot: AiBot, path: string): boolean {
  if (!config.robots || path === '/robots.txt' || bot.category === 'search-engine') {
    return false; // Search engines are never in the robots.txt this package writes.
  }
  if (config.robots[bot.category] === 'block') {
    return true;
  }
  // Disallow lines match by prefix, as crawlers read them.
  return config.exclude.some((excluded) => excluded !== '' && path.startsWith(excluded));
}

/** The two-letter country hosts and CDNs add to requests. */
function countryOf(request: Request): string | null {
  const headers = request.headers;
  const value = (headers.get('cf-ipcountry') ?? headers.get('x-vercel-ip-country') ?? headers.get('cloudfront-viewer-country') ?? '').toUpperCase();
  return /^[A-Z]{2}$/.test(value) && value !== 'XX' && value !== 'T1' ? value : null;
}

/** The visit for a question an agent asked (search, MCP, A2A), or null without Insights. */
export function queryVisit(config: ResolvedConfig, request: Request, path: string, query: VisitQuery): Visit | null {
  if (!config.insights.enabled) {
    return null;
  }
  const userAgent = request.headers.get('user-agent') ?? '';
  const bot = detectBot(userAgent);
  const visit: Visit = {
    agent: bot ? bot.name : otherAgentName(userAgent),
    category: bot ? bot.category : 'agent',
    path,
    format: 'api',
    query: { ...query, text: maskQuery(query.text) },
  };
  const country = countryOf(request);
  return country ? { ...visit, country } : visit;
}

/** Email addresses and long numbers (phone, card, order numbers) never leave the site. */
export function maskQuery(text: string): string {
  return text
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]')
    .replace(/\d[\d\s-]{5,}\d/g, '[number]')
    .replace(/[\u0000-\u001f]/g, ' ')
    .trim()
    .slice(0, 120);
}

/**
 * Hands a visit to `insights.onVisit` and sends it to Insights when there's a
 * key. Never throws and never takes long (2 seconds at most): call it after
 * the response is on its way, with `waitUntil` where the platform has one.
 */
export async function reportVisit(config: ResolvedConfig, visit: Visit, request: Request, site: string, ip?: string | null): Promise<void> {
  const { onVisit, key, endpoint } = config.insights;
  if (key && visit.category !== 'referral' && visit.category !== 'agent') {
    const verified = await verifyBot(endpoint, visit.agent, ip ?? clientIp(request));
    if (verified !== null) {
      visit = { ...visit, verified };
    }
  }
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

/** For tests: forget any pause after "limit reached", and the bots' IP ranges. */
export function clearInsightsPause(): void {
  pausedUntil.clear();
  ranges = null;
}

/**
 * The IP ranges AI companies publish for their bots, by bot name, fetched
 * from Insights (which gathers them each day) and kept for a day.
 */
let ranges: { bots: Record<string, string[]>; until: number } | null = null;

async function botRanges(endpoint: string): Promise<Record<string, string[]>> {
  if (ranges && ranges.until > Date.now()) {
    return ranges.bots;
  }
  let bots: Record<string, string[]> = {};
  try {
    const response = await fetch(new URL('/v1/ranges', endpoint), { signal: AbortSignal.timeout(SEND_TIMEOUT_MS) });
    if (response.ok) {
      const body = (await response.json()) as { bots?: Record<string, string[]> };
      bots = body.bots ?? {};
    }
  } catch {
    // Unreachable: visits go without "verified" for now, and it's asked again in an hour.
    ranges = { bots, until: Date.now() + 60 * 60 * 1000 };
    return bots;
  }
  ranges = { bots, until: Date.now() + 24 * 60 * 60 * 1000 };
  return bots;
}

/** true or false when the bot publishes its IP ranges and the address is known; else null. */
async function verifyBot(endpoint: string, agent: string, ip: string | null): Promise<boolean | null> {
  if (!ip) {
    return null;
  }
  const list = (await botRanges(endpoint))[agent];
  return list && list.length ? ipInRanges(ip, list) : null;
}

/** The visitor's address, from the headers hosts and proxies add. Used only to check bots' ranges: never sent or kept. */
function clientIp(request: Request): string | null {
  const headers = request.headers;
  const value =
    headers.get('cf-connecting-ip') ??
    headers.get('x-real-ip') ??
    headers.get('x-vercel-forwarded-for') ??
    (headers.get('x-forwarded-for') ?? '').split(',')[0];
  return value ? value.trim() : null;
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
