/**
 * The core, end to end with a pretend site: requests go in, answers come
 * out. The pretend site's pages are served by a fake fetch, so no network.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { clearCache, createAgents, INTERNAL_HEADER, resolveConfig, robotsTxt, type AgentsConfig } from '../src/index.js';
import { Site } from '../src/site.js';

const ORIGIN = 'https://bakery.example';

const layout = (title: string, main: string) => `<!doctype html><html lang="en-GB"><head>
<title>${title}</title><meta name="description" content="About ${title}">
<script>window.tracking = true;</script><style>body{color:red}</style></head><body>
<header><nav><a href="/">Home</a> <a href="/menu">Menu</a></nav></header>
<main>${main}</main>
<footer>© Harbour Bakery · newsletter sign-up</footer>
<script>self.__next_f.push([1,"lots of framework data"])</script></body></html>`;

const pages: Record<string, string> = {
  '/': layout('Harbour Bakery', '<h1>Fresh bread</h1><p>Sourdough every morning.</p><div aria-hidden="true">✦</div><img src="/logo.png">'),
  '/menu': layout('Menu', '<h1>Menu</h1><h2>Cakes</h2><table><tr><th>Cake</th><th>Price</th></tr><tr><td>Carrot cake</td><td>£3.50</td></tr></table><p>Our cakes contain walnuts.</p><form><input name="x"><button>Go</button></form><a href="/opening-times">Times</a>'),
  '/opening-times': layout('Opening times – Harbour Bakery', '<h1>Opening times</h1><ul><li>Monday: 7am</li><li>Sunday: closed</li></ul><h2>Christmas</h2><p>Closed 25 to 28 December.</p>'),
  '/admin': layout('Admin', '<h1>Secret</h1>'),
};

const sitemap = `<?xml version="1.0"?><urlset><url><loc>${ORIGIN}/</loc></url><url><loc>${ORIGIN}/menu</loc></url>
<url><loc>${ORIGIN}/opening-times</loc></url><url><loc>${ORIGIN}/admin</loc></url><url><loc>https://elsewhere.example/x</loc></url></urlset>`;

/** The pretend site. Records every fetch, to prove the internal header is sent. */
const fetched: Array<{ url: string; headers: Record<string, string> }> = [];
async function fakeFetch(input: string, init?: RequestInit): Promise<Response> {
  const url = new URL(input);
  fetched.push({ url: input, headers: (init?.headers ?? {}) as Record<string, string> });
  if (url.pathname === '/sitemap.xml') {
    return new Response(sitemap, { headers: { 'content-type': 'application/xml' } });
  }
  const html = pages[url.pathname];
  return html
    ? new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })
    : new Response('<h1>404</h1>', { status: 404, headers: { 'content-type': 'text/html' } });
}

const config: AgentsConfig = {
  name: 'Harbour Bakery',
  description: 'Bread and cakes by the harbour.',
  siteUrl: ORIGIN,
  robots: { training: 'block' },
  contentSignals: { aiTrain: false },
};

/** The core with the fake fetch in place of the real one. */
function agents(overrides: Partial<AgentsConfig> = {}) {
  const instance = createAgents({ ...config, ...overrides });
  globalThis.fetch = fakeFetch as typeof fetch;
  return instance;
}

async function ask(path: string, init: RequestInit = {}, overrides: Partial<AgentsConfig> = {}) {
  const instance = agents(overrides);
  const request = new Request(ORIGIN + path, init);
  const route = instance.match(request);
  if (!route) {
    return null;
  }
  return instance.handle(request, route);
}

beforeEach(() => {
  clearCache();
  fetched.length = 0;
});

describe('Markdown versions of pages', () => {
  it('gives a page as Markdown at /page.md, with front matter and only its own content', async () => {
    const response = (await ask('/menu.md'))!;
    const markdown = await response.text();

    expect(response.headers.get('content-type')).toContain('text/markdown');
    expect(response.headers.get('vary')).toBe('Accept');
    expect(response.headers.get('x-accessible-to-agents')).toBe('md');
    expect(Number(response.headers.get('x-markdown-tokens'))).toBeGreaterThan(10);
    expect(response.headers.get('link')).toBe(`<${ORIGIN}/menu>; rel="canonical"`);
    expect(markdown).toMatch(/^---\ntitle: "Menu"\ndescription: "About Menu"\nurl: "https:\/\/bakery\.example\/menu"\nlang: "en-GB"\n---\n/);
    expect(markdown).toContain('# Menu');
    expect(markdown).toContain('| Carrot cake | £3.50 |'); // Tables stay tables.
    expect(markdown).toContain(`[Times](${ORIGIN}/opening-times)`); // Links made absolute.
    for (const left_out of ['tracking', 'color:red', 'newsletter', '__next_f', 'Go', 'Home']) {
      expect(markdown).not.toContain(left_out);
    }
    // The page was fetched by the site itself, marked so the framework passes it through.
    expect(fetched[0].headers[INTERNAL_HEADER]).toBe('fetch');
  });

  it('answers Accept: text/markdown and ?format=md at the page’s own address, and /index.md for the homepage', async () => {
    expect(await (await ask('/menu', { headers: { accept: 'text/markdown' } }))!.text()).toContain('# Menu');
    expect(await (await ask('/menu?format=md'))!.text()).toContain('# Menu');
    const home = await (await ask('/index.md'))!.text();
    expect(home).toContain('# Fresh bread');
    expect(home).not.toContain('✦'); // aria-hidden decoration.
  });

  it('leaves browsers, files and the site’s own fetches alone', async () => {
    expect(await ask('/menu', { headers: { accept: 'text/html' } })).toBeNull();
    expect(await ask('/logo.png', { headers: { accept: 'text/markdown' } })).toBeNull();
    expect(await ask('/menu.md', { headers: { [INTERNAL_HEADER]: 'fetch' } })).toBeNull();
  });

  it('says not found for missing and excluded pages', async () => {
    expect((await ask('/nothing-here.md'))!.status).toBe(404);
    expect((await ask('/admin.md'))!.status).toBe(404);
  });

  it('drops the site name from titles, and writes lists the usual way', async () => {
    const markdown = await (await ask('/opening-times.md'))!.text();
    expect(markdown).toContain('title: "Opening times"');
    expect(markdown).toContain('- Monday: 7am\n- Sunday: closed');
  });

  it('can be switched off', async () => {
    expect(await ask('/menu.md', {}, { markdown: { enabled: false } })).toBeNull();
  });

  it('adds a Link header to HTML pages so agents find their Markdown', () => {
    const headers = agents().pageHeaders(new Request(`${ORIGIN}/`));
    expect(headers.link).toContain(`<${ORIGIN}/index.md>; rel="alternate"; type="text/markdown"`);
    expect(headers.link).toContain('rel="api-catalog"');
    expect(headers['content-signal']).toBe('search=yes, ai-input=yes, ai-train=no');
  });
});

describe('llms.txt and the page lists', () => {
  it('lists every page from the sitemap, without excluded pages or other sites', async () => {
    const llms = await (await ask('/llms.txt'))!.text();
    expect(llms).toContain('# Harbour Bakery\n\n> Bread and cakes by the harbour.');
    expect(llms).toContain(`- [Menu](${ORIGIN}/menu.md): About Menu`);
    expect(llms).toContain(`- [Opening times](${ORIGIN}/opening-times.md)`);
    expect(llms).toContain(`- [Harbour Bakery](${ORIGIN}/index.md)`);
    expect(llms).not.toContain('Admin');
    expect(llms).not.toContain('elsewhere');

    const full = await (await ask('/llms-full.txt'))!.text();
    expect(full).toContain('Closed 25 to 28 December.');
    expect(await (await ask('/sitemap.md'))!.text()).toContain(`- [Menu](${ORIGIN}/menu.md)`);
  });

  it('uses the pages the config lists, when it lists them', async () => {
    const llms = await (await ask('/llms.txt', {}, { pages: [{ path: '/menu', title: 'Our menu' }] }))!.text();
    expect(llms).toContain(`- [Our menu](${ORIGIN}/menu.md)`);
    expect(llms).not.toContain('Opening times');
  });
});

describe('robots.txt, content signals and the licence', () => {
  it('blocks training crawlers and allows the rest', () => {
    const robots = robotsTxt(resolveConfig(config), ORIGIN);
    expect(robots).not.toMatch(/Googlebot|bingbot/i); // Search engines: never blocked by this package.
    expect(robots).toContain('User-agent: GrokBot');
    expect(robots).toContain('Content-Signal: search=yes, ai-input=yes, ai-train=no');
    expect(robots).toMatch(/# AI crawlers that collect content to train models: blocked\nUser-agent: GPTBot\n[\s\S]*?Disallow: \/\n/);
    expect(robots).toMatch(/# AI search crawlers: allowed\nUser-agent: OAI-SearchBot[\s\S]*?Disallow: \/api\nDisallow: \/admin\n/);
    expect(robots).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
  });

  it('serves robots.txt and license.xml unless switched off', async () => {
    expect((await ask('/robots.txt'))!.status).toBe(200);
    expect(await (await ask('/license.xml'))!.text()).toContain('<permits type="usage">ai-all</permits>');
    expect(await ask('/robots.txt', {}, { robots: false })).toBeNull();
  });
});

describe('Agent search', () => {
  it('finds the section that answers a question, singular or plural', async () => {
    const markdown = await (await ask('/.well-known/search?q=walnut'))!.text();
    expect(markdown).toContain('# Search results for “walnut” on Harbour Bakery');
    expect(markdown).toContain(`**[Cakes](${ORIGIN}/menu)**`);

    const json = await (await ask('/.well-known/search?q=christmas+closed', { headers: { accept: 'application/json' } }))!.json();
    expect(json.results[0]).toMatchObject({ title: 'Christmas', page: 'Opening times', markdownUrl: `${ORIGIN}/opening-times.md` });
  });

  it('asks for a question when there isn’t one', async () => {
    expect((await ask('/.well-known/search'))!.status).toBe(400);
  });
});

describe('MCP server', () => {
  const rpc = (body: object) => ask('/mcp', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });

  it('initializes, lists its tools and runs them', async () => {
    const init = await (await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }))!.json();
    expect(init.result.protocolVersion).toBe('2025-06-18');
    expect(init.result.serverInfo.title).toBe('Harbour Bakery');

    const list = await (await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }))!.json();
    expect(list.result.tools.map((tool: { name: string }) => tool.name)).toEqual(['search', 'get-page', 'list-pages']);

    const found = await (await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'search', arguments: { query: 'carrot cake' } } }))!.json();
    expect(found.result.structuredContent.results[0].title).toBe('Cakes');

    const page = await (await rpc({ jsonrpc: '2.0', id: 'p<b>', method: 'tools/call', params: { name: 'get-page', arguments: { url: '/opening-times' } } }))!.json();
    expect(page.id).toBe('p'); // Ids are echoed back without markup.
    expect(page.result.content[0].text).toContain('# Opening times');
  });

  it('refuses pages on other sites, and odd messages', async () => {
    const other = await (await rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get-page', arguments: { url: 'https://elsewhere.example/x' } } }))!.json();
    expect(other.result.isError).toBe(true);
    expect(fetched.some((call) => call.url.includes('elsewhere'))).toBe(false);

    expect((await ask('/mcp', { method: 'POST', body: 'not json' }))!.status).toBe(400);
    expect((await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' }))!.status).toBe(202);
    expect((await ask('/mcp'))!.status).toBe(405);
  });
});

describe('A2A agent and discovery files', () => {
  it('answers a question with search results, and a page address with the page', async () => {
    const send = (text: string) =>
      ask('/a2a', { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'SendMessage', params: { message: { parts: [{ text }] } } }) });
    const answer = await (await send('When are you closed at Christmas?'))!.json();
    expect(answer.result.message.parts[0].text).toContain('Opening times');
    const page = await (await send(`${ORIGIN}/menu`))!.json();
    expect(page.result.message.parts[0].text).toContain('# Menu');
  });

  it('serves the agent card, catalogs and the Agent Skill with a matching digest', async () => {
    expect((await (await ask('/.well-known/agent-card.json'))!.json()).supportedInterfaces[0].url).toBe(`${ORIGIN}/a2a`);
    expect((await (await ask('/.well-known/api-catalog'))!.json()).linkset).toHaveLength(3);
    expect((await (await ask('/mcp/server-card'))!.json()).name).toBe('example.bakery/site');

    const index = await (await ask('/.well-known/agent-skills/index.json'))!.json();
    const skill = await (await ask(new URL(index.skills[0].url).pathname))!.text();
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(skill));
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    expect(index.skills[0].digest).toBe(`sha256:${hex}`);
    expect(skill).toContain('/.well-known/search?q=your+question');
  });
});

describe('A site in a folder', () => {
  /** The same bakery, served under /shop: the fake fetch removes the folder. */
  async function inFolder(path: string, init: RequestInit = {}) {
    const instance = createAgents({ ...config, siteUrl: `${ORIGIN}/shop` });
    globalThis.fetch = ((input: string, options?: RequestInit) => {
      const url = new URL(input);
      if (!url.pathname.startsWith('/shop')) {
        return Promise.resolve(new Response('not here', { status: 404 }));
      }
      url.pathname = url.pathname.slice('/shop'.length) || '/';
      const shifted = url.pathname === '/sitemap.xml'
        ? Promise.resolve(new Response(sitemap.replaceAll(`${ORIGIN}/`, `${ORIGIN}/shop/`), { headers: { 'content-type': 'application/xml' } }))
        : fakeFetch(url.toString(), options);
      return shifted;
    }) as typeof fetch;
    const request = new Request(ORIGIN + path, init);
    const route = instance.match(request);
    return { instance, request, response: route ? await instance.handle(request, route) : null };
  }

  it('answers inside the folder, with addresses inside it', async () => {
    const { response } = await inFolder('/shop/menu.md');
    const markdown = await response!.text();
    expect(markdown).toContain('# Menu');
    expect(markdown).toContain(`url: "${ORIGIN}/shop/menu"`);

    const llms = await (await inFolder('/shop/llms.txt')).response!.text();
    expect(llms).toContain(`- [Menu](${ORIGIN}/shop/menu.md)`);
    expect(llms).toContain(`- [Harbour Bakery](${ORIGIN}/shop/index.md)`);
    expect(llms).not.toContain('elsewhere');

    const index = await (await inFolder('/shop/.well-known/agent-skills/index.json')).response!.json();
    expect((await inFolder(new URL(index.skills[0].url).pathname)).response!.status).toBe(200);
  });

  it('adds the folder to page headers, and leaves the rest of the domain alone', async () => {
    const { instance } = await inFolder('/shop/menu');
    expect(instance.pageHeaders(new Request(`${ORIGIN}/shop/menu`)).link).toContain(`<${ORIGIN}/shop/menu.md>`);
    expect(instance.pageHeaders(new Request(`${ORIGIN}/shop`)).link).toContain(`<${ORIGIN}/shop/index.md>`);
    expect((await inFolder('/llms.txt')).response).toBeNull();
  });
});

describe('Site', () => {
  it('tidies paths and refuses what agents shouldn’t get', () => {
    const site = new Site(resolveConfig(config), ORIGIN, fakeFetch);
    expect(site.pagePath('/menu/')).toBe('/menu');
    expect(site.pagePath('/menu.md')).toBe('/menu');
    expect(site.pagePath('/index.md')).toBe('/');
    expect(site.pagePath('/api/orders')).toBeNull();
    expect(site.pagePath('/admin')).toBeNull();
    expect(site.pagePath('/report.pdf')).toBeNull();
    expect(site.pagePath('https://elsewhere.example/menu')).toBeNull();
  });
});
