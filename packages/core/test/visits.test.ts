/**
 * Counting AI agents' visits (Insights): which requests count, what is
 * reported, and sending to the Insights service.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AI_BOTS, AI_REFERRERS, clearCache, createAgents, createRouter, detectBot, type AgentsConfig, type Visit } from '../src/index.js';
import { clearInsightsPause } from '../src/visits.js';

const ORIGIN = 'https://bakery.example';
const GPTBOT = 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)';
const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36';

const get = (path: string, headers: Record<string, string> = {}) => new Request(ORIGIN + path, { headers });

function router(insights: AgentsConfig['insights'] = { onVisit: () => {} }, extra: Partial<AgentsConfig> = {}) {
  return createRouter({ name: 'Bakery', siteUrl: ORIGIN, insights, ...extra });
}

/** match() then visit(), as the framework packages do. */
function visitOf(path: string, headers: Record<string, string>, response?: { status: number; contentType: string | null }, insights?: AgentsConfig['insights']) {
  const r = router(insights);
  const request = get(path, headers);
  return r.visit(request, r.match(request), response);
}

afterEach(() => {
  vi.unstubAllGlobals();
  clearInsightsPause();
});

describe('The shared lists', () => {
  it('bots.ts and referrers.ts match data/*.json, the list shared with the WordPress plugin and the PHP packages', () => {
    const bots = JSON.parse(readFileSync(new URL('../../../data/ai-bots.json', import.meta.url), 'utf8')).bots;
    expect(AI_BOTS).toEqual(bots.map(({ id: _id, ...bot }: { id: string }) => bot));
    const referrers = JSON.parse(readFileSync(new URL('../../../data/ai-referrers.json', import.meta.url), 'utf8')).referrers;
    expect(AI_REFERRERS).toEqual(referrers);
  });

  it('finds bots in any case, and the more specific name first', () => {
    expect(detectBot(GPTBOT)?.name).toBe('GPTBot');
    expect(detectBot('mozilla/5.0 (compatible; claude-searchbot/1.0)')?.name).toBe('Claude-SearchBot');
    expect(detectBot('Mozilla/5.0 (compatible; Google-Agent)')?.category).toBe('user');
    expect(detectBot(BROWSER)).toBeNull();
  });
});

describe('Which requests count', () => {
  it('a known bot reading a page, its Markdown, llms.txt or robots.txt', () => {
    expect(visitOf('/menu', { 'user-agent': GPTBOT })).toEqual({ agent: 'GPTBot', category: 'training', path: '/menu', format: 'html' });
    expect(visitOf('/menu.md', { 'user-agent': GPTBOT })).toEqual({ agent: 'GPTBot', category: 'training', path: '/menu.md', format: 'md' });
    expect(visitOf('/llms.txt', { 'user-agent': 'Claude-User/1.0' })).toMatchObject({ agent: 'Claude-User', category: 'user', format: 'txt' });
    expect(visitOf('/robots.txt', { 'user-agent': GPTBOT })).toMatchObject({ format: 'txt' });
  });

  it('Gemini’s fetchers, and the search engines Gemini and Copilot read through', () => {
    // Seen from Gemini Deep Research on a real site: its URL-context fetcher, then Googlebot fetching the pages it researched.
    expect(visitOf('/guide', { 'user-agent': 'GoogleAgent-URLContext' })).toMatchObject({ agent: 'GoogleAgent-URLContext', category: 'user', format: 'html' });
    const googlebot = 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/99.0.4844.84 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
    expect(visitOf('/forms', { 'user-agent': googlebot })).toMatchObject({ agent: 'Googlebot', category: 'search-engine', format: 'html' });
    expect(visitOf('/robots.txt', { 'user-agent': googlebot })).toBeNull(); // Every crawler reads it.
    expect(visitOf('/', { 'user-agent': 'SofyaBot/1.0 (+https://sofya.co/bot)' })).toMatchObject({ agent: 'SofyaBot', category: 'search' });
    expect(visitOf('/', { 'user-agent': 'Mozilla/5.0 (compatible; ExaUser/1.0; +https://exauser.crawler.exa.ai)' })).toMatchObject({ agent: 'ExaUser', category: 'user' });
  });

  it('another client fetching Markdown, by its first User-Agent word only', () => {
    expect(visitOf('/menu', { 'user-agent': 'curl/8.5.0', accept: 'text/markdown' })).toEqual({ agent: 'curl', category: 'agent', path: '/menu', format: 'md' });
    expect(visitOf('/menu.md', { 'user-agent': BROWSER })).toMatchObject({ agent: 'Other agent', category: 'agent' });
  });

  it('a person sent by an AI assistant, unless referrals are switched off', () => {
    expect(visitOf('/menu', { 'user-agent': BROWSER, referer: 'https://chatgpt.com/' })).toMatchObject({ agent: 'ChatGPT', category: 'referral', format: 'html' });
    expect(visitOf('/menu?utm_source=perplexity', { 'user-agent': BROWSER })).toMatchObject({ agent: 'Perplexity', category: 'referral' });
    expect(visitOf('/menu', { 'user-agent': BROWSER, referer: 'https://chatgpt.com/' }, undefined, { onVisit: () => {}, referrals: false })).toBeNull();
  });

  it('never people’s ordinary visits, other crawlers’ robots.txt, files or prefetches', () => {
    expect(visitOf('/menu', { 'user-agent': BROWSER, referer: 'https://www.google.com/' })).toBeNull();
    expect(visitOf('/robots.txt', { 'user-agent': 'Googlebot/2.1' })).toBeNull();
    expect(visitOf('/logo.png', { 'user-agent': GPTBOT })).toBeNull();
    expect(visitOf('/mcp', { 'user-agent': GPTBOT })).toBeNull();
    expect(visitOf('/menu', { 'user-agent': GPTBOT, rsc: '1' })).toBeNull();
    expect(visitOf('/menu', { 'user-agent': GPTBOT, purpose: 'prefetch' })).toBeNull();
    expect(visitOf('/data', { 'user-agent': GPTBOT }, { status: 200, contentType: 'application/json' })).toBeNull();
    expect(visitOf('/menu', { 'user-agent': GPTBOT, 'x-accessible-to-agents': '1' })).toBeNull();
  });

  it('missing pages, with their status and size, so agents’ errors show', () => {
    expect(visitOf('/missing', { 'user-agent': GPTBOT }, { status: 404, contentType: 'text/html' })).toMatchObject({ path: '/missing', status: 404 });
    expect(visitOf('/gone', { 'user-agent': GPTBOT }, { status: 410, contentType: 'application/json' })).toMatchObject({ status: 410 });
    expect(visitOf('/menu', { 'user-agent': GPTBOT }, { status: 200, contentType: 'text/html', contentLength: 5120 })).toMatchObject({ status: 200, bytes: 5120 });
  });

  it('the country a host adds, and pages robots.txt tells the crawler not to read', () => {
    expect(visitOf('/menu', { 'user-agent': GPTBOT, 'cf-ipcountry': 'gb' })?.country).toBe('GB');
    expect(visitOf('/menu', { 'user-agent': GPTBOT, 'cf-ipcountry': 'XX' })?.country).toBeUndefined();
    expect(visitOf('/admin/users', { 'user-agent': GPTBOT })?.robots).toBe('blocked');
    expect(visitOf('/menu', { 'user-agent': GPTBOT })?.robots).toBeUndefined();
    const blocking = router({ onVisit: () => {} }, { robots: { training: 'block' } });
    const request = get('/menu', { 'user-agent': GPTBOT });
    expect(blocking.visit(request, null)?.robots).toBe('blocked');
    const claudeUser = get('/menu', { 'user-agent': 'Claude-User/1.0' });
    expect(blocking.visit(claudeUser, null)?.robots).toBeUndefined();
  });

  it('nothing at all until there is an onVisit or a key', () => {
    const r = createRouter({ name: 'Bakery', siteUrl: ORIGIN });
    const request = get('/menu.md', { 'user-agent': GPTBOT });
    expect(r.visit(request, r.match(request))).toBeNull();
  });

  it('paths without the folder a site is in', () => {
    const r = createRouter({ name: 'Bakery', siteUrl: ORIGIN + '/shop', insights: { onVisit: () => {} } });
    const inside = new Request(ORIGIN + '/shop/menu', { headers: { 'user-agent': GPTBOT } });
    expect(r.visit(inside, r.match(inside))?.path).toBe('/menu');
    const outside = new Request(ORIGIN + '/menu', { headers: { 'user-agent': GPTBOT } });
    expect(r.visit(outside, r.match(outside))).toBeNull();
  });
});

describe('Reporting', () => {
  const visit: Visit = { agent: 'GPTBot', category: 'training', path: '/menu', format: 'html' };

  async function report(r: ReturnType<typeof router>): Promise<void> {
    const pending: Promise<unknown>[] = [];
    r.report(visit, get('/menu'), (promise) => pending.push(promise));
    await Promise.all(pending);
  }

  it('calls onVisit, and a failing onVisit never throws', async () => {
    const seen: Visit[] = [];
    await report(router({ onVisit: (v) => void seen.push(v) }));
    expect(seen).toEqual([visit]);
    await expect(report(router({ onVisit: () => { throw new Error('broken'); } }))).resolves.toBeUndefined();
  });

  it('sends the visit with the key, and stops sending until the time Insights gives after "limit reached"', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    let answer = new Response(null, { status: 202 });
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return answer;
    });
    const r = router({ key: 'ata_test_123' });

    await report(r);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://insights.accessibletoagents.com/v1/visits');
    expect((calls[0].init.headers as Record<string, string>).authorization).toBe('Bearer ata_test_123');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ site: 'bakery.example', visits: [visit] });

    answer = new Response(JSON.stringify({ until: new Date(Date.now() + 60_000).toISOString() }), { status: 429 });
    await report(r);
    await report(r);
    expect(calls).toHaveLength(2);
  });

  it('checks a bot against the IP ranges its company publishes, without sending the address', async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal('fetch', async (url: URL | string, init?: RequestInit) => {
      if (String(url).endsWith('/v1/ranges')) {
        return new Response(JSON.stringify({ bots: { GPTBot: ['20.171.206.0/24', '2600:1f28::/32'] } }));
      }
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: 202 });
    });
    const r = router({ key: 'ata_test_123' });
    const send = async (ip: string, agent = 'GPTBot') => {
      const pending: Promise<unknown>[] = [];
      r.report({ ...visit, agent }, get('/menu', { 'x-forwarded-for': `${ip}, 10.0.0.1` }), (p) => pending.push(p));
      await Promise.all(pending);
    };
    await send('20.171.206.7');
    await send('203.0.113.9');
    await send('2600:1f28:3c::5');
    await send('203.0.113.9', 'ClaudeBot');
    const sent = bodies.map((body) => (body as { visits: Visit[] }).visits[0]);
    expect(sent.map((v) => v.verified)).toEqual([true, false, true, undefined]);
    expect(JSON.stringify(bodies)).not.toContain('203.0.113.9');
  });

  it('never throws when Insights is unreachable', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('fetch failed');
    });
    await expect(report(router({ key: 'ata_test_123' }))).resolves.toBeUndefined();
  });
});

describe('Questions agents ask', () => {
  it('search, MCP and A2A questions are reported, with emails and long numbers masked', async () => {
    // The pretend site's one page, served by a fake fetch.
    vi.stubGlobal('fetch', async () => new Response('<html><head><title>Menu</title></head><body><main><h1>Menu</h1><p>Sourdough and vegan cakes.</p></main></body></html>', { headers: { 'content-type': 'text/html' } }));
    clearCache();
    const seen: Visit[] = [];
    const agents = createAgents({
      name: 'Bakery',
      siteUrl: ORIGIN,
      pages: [{ path: '/menu', title: 'Menu' }],
      insights: { onVisit: (v) => void seen.push(v) },
    });
    const pending: Promise<unknown>[] = [];
    const keep = (p: Promise<unknown>) => void pending.push(p);
    const ask = async (request: Request) => {
      const route = agents.match(request);
      await agents.handle(request, route!, ORIGIN, keep);
    };
    await ask(get('/.well-known/search?q=vegan+cakes', { 'user-agent': 'Claude-User/1.0' }));
    const rpc = (body: object) => new Request(ORIGIN + '/mcp', { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'python-httpx/0.27' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, ...body }) });
    await ask(rpc({ method: 'tools/call', params: { name: 'search', arguments: { query: 'call me on 07700 900123 or a@b.com' } } }));
    await ask(rpc({ method: 'tools/call', params: { name: 'get-page', arguments: { url: ORIGIN + '/menu' } } }));
    await ask(rpc({ method: 'tools/list' }));
    await Promise.all(pending);

    expect(seen).toEqual([
      { agent: 'Claude-User', category: 'user', path: '/.well-known/search', format: 'api', query: { source: 'search', tool: 'search', text: 'vegan cakes', results: 1 } },
      { agent: 'python-httpx', category: 'agent', path: '/mcp', format: 'api', query: { source: 'mcp', tool: 'search', text: 'call me on [number] or [email]', results: 0 } },
      { agent: 'python-httpx', category: 'agent', path: '/mcp', format: 'api', query: { source: 'mcp', tool: 'get-page', text: '/menu', results: 1 } },
    ]);
  });
});

describe('IP ranges', () => {
  it('matches IPv4, IPv6 and IPv4 written as IPv6', async () => {
    const { ipInRange } = await import('../src/ip.js');
    expect(ipInRange('66.249.64.5', '66.249.64.0/27')).toBe(true);
    expect(ipInRange('66.249.64.40', '66.249.64.0/27')).toBe(false);
    expect(ipInRange('::ffff:66.249.64.5', '66.249.64.0/27')).toBe(true);
    expect(ipInRange('2001:4860:4801:10::1', '2001:4860:4801:10::/64')).toBe(true);
    expect(ipInRange('2001:4860:4801:11::1', '2001:4860:4801:10::/64')).toBe(false);
    expect(ipInRange('not an ip', '66.249.64.0/27')).toBe(false);
    expect(ipInRange('66.249.64.5', '2001:4860::/32')).toBe(false);
  });
});
