/**
 * Counting AI agents' visits (Insights): which requests count, what is
 * reported, and sending to the Insights service.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AI_BOTS, AI_REFERRERS, createRouter, detectBot, type AgentsConfig, type Visit } from '../src/index.js';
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

  it('another client fetching Markdown, by its first User-Agent word only', () => {
    expect(visitOf('/menu', { 'user-agent': 'curl/8.5.0', accept: 'text/markdown' })).toEqual({ agent: 'curl', category: 'agent', path: '/menu', format: 'md' });
    expect(visitOf('/menu.md', { 'user-agent': BROWSER })).toMatchObject({ agent: 'Other agent', category: 'agent' });
  });

  it('a person sent by an AI assistant, unless referrals are switched off', () => {
    expect(visitOf('/menu', { 'user-agent': BROWSER, referer: 'https://chatgpt.com/' })).toMatchObject({ agent: 'ChatGPT', category: 'referral', format: 'html' });
    expect(visitOf('/menu?utm_source=perplexity', { 'user-agent': BROWSER })).toMatchObject({ agent: 'Perplexity', category: 'referral' });
    expect(visitOf('/menu', { 'user-agent': BROWSER, referer: 'https://chatgpt.com/' }, undefined, { onVisit: () => {}, referrals: false })).toBeNull();
  });

  it('never people’s ordinary visits, other crawlers’ robots.txt, files, prefetches or failed pages', () => {
    expect(visitOf('/menu', { 'user-agent': BROWSER, referer: 'https://www.google.com/' })).toBeNull();
    expect(visitOf('/robots.txt', { 'user-agent': 'Googlebot/2.1' })).toBeNull();
    expect(visitOf('/logo.png', { 'user-agent': GPTBOT })).toBeNull();
    expect(visitOf('/mcp', { 'user-agent': GPTBOT })).toBeNull();
    expect(visitOf('/menu', { 'user-agent': GPTBOT, rsc: '1' })).toBeNull();
    expect(visitOf('/menu', { 'user-agent': GPTBOT, purpose: 'prefetch' })).toBeNull();
    expect(visitOf('/missing', { 'user-agent': GPTBOT }, { status: 404, contentType: 'text/html' })).toBeNull();
    expect(visitOf('/data', { 'user-agent': GPTBOT }, { status: 200, contentType: 'application/json' })).toBeNull();
    expect(visitOf('/menu', { 'user-agent': GPTBOT, 'x-accessible-to-agents': '1' })).toBeNull();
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

  it('never throws when Insights is unreachable', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('fetch failed');
    });
    await expect(report(router({ key: 'ata_test_123' }))).resolves.toBeUndefined();
  });
});
