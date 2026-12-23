/**
 * The middleware in a real Express app (and a plain Node server), on a free
 * port: the core fetches the app's own pages over HTTP, as in production.
 */
import express from 'express';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { clearCache, type Visit } from '@accessibletoagents/core';
import { agents } from '../src/index.js';

const page = (title: string, body: string) =>
  `<!doctype html><html lang="en"><head><title>${title}</title></head><body><nav><a href="/">Home</a></nav><main>${body}</main><footer>Footer</footer></body></html>`;

let server: Server | undefined;
afterEach(() => {
  server?.close();
  server = undefined;
  clearCache();
});

/** Starts `app` on a free port; `configure` gets the address to build the config with. */
async function start(build: (siteUrl: string) => (req: any, res: any) => void, folder = ''): Promise<string> {
  let handler: (req: any, res: any) => void = () => {};
  server = createServer((req, res) => handler(req, res));
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  handler = build(origin + folder);
  return origin + folder;
}

function bakeryApp(siteUrl: string, { folder = '', parseJson = false, onVisit = undefined as ((visit: Visit) => void) | undefined } = {}) {
  const site = express.Router();
  if (parseJson) {
    site.use(express.json()); // A body parser before the middleware: it must still get MCP's body.
  }
  site.use(agents({ name: 'Bakery', siteUrl, pages: [{ path: '/' }, { path: '/menu' }], insights: onVisit ? { onVisit } : undefined }));
  site.get('/', (req, res) => res.send(page('Bakery', '<h1>Fresh bread</h1>')));
  site.get('/menu', (req, res) => res.send(page('Menu', '<h1>Menu</h1><h2>Cakes</h2><p>Carrot cake with walnuts.</p>')));
  const app = express();
  app.use(folder || '/', site);
  return app;
}

const mcpSearch = (site: string) =>
  fetch(`${site}/mcp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'search', arguments: { query: 'walnuts' } } }),
  }).then((response) => response.json());

describe('Express', () => {
  it('serves pages as Markdown and llms.txt, and adds the Link header to pages', async () => {
    const site = await start((siteUrl) => bakeryApp(siteUrl));
    const markdown = await fetch(`${site}/menu.md`);
    expect(markdown.headers.get('content-type')).toContain('text/markdown');
    expect(await markdown.text()).toMatch(/# Menu[\s\S]*Carrot cake/);
    expect(await (await fetch(`${site}/menu`, { headers: { accept: 'text/markdown' } })).text()).toContain('# Menu');
    expect(await (await fetch(`${site}/llms.txt`)).text()).toContain(`(${site}/menu.md)`);

    const html = await fetch(`${site}/menu`);
    expect(await html.text()).toContain('<footer>');
    expect(html.headers.get('link')).toBe(`<${site}/menu.md>; rel="alternate"; type="text/markdown"`);
    expect(html.headers.get('vary')).toContain('Accept');
  });

  it('reads the MCP request body, with or without express.json() before it', async () => {
    const plain = await start((siteUrl) => bakeryApp(siteUrl));
    expect((await mcpSearch(plain)).result.structuredContent.results[0].title).toBe('Cakes');
    server!.close();
    clearCache();
    const parsed = await start((siteUrl) => bakeryApp(siteUrl, { parseJson: true }));
    expect((await mcpSearch(parsed)).result.structuredContent.results[0].title).toBe('Cakes');
  });

  it('counts AI agents’ visits once the response has gone, missing pages with their status, and never people’s visits', async () => {
    const visits: Visit[] = [];
    const site = await start((siteUrl) => bakeryApp(siteUrl, { onVisit: (visit) => void visits.push(visit) }));
    const gptbot = { 'user-agent': 'Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)' };
    await (await fetch(`${site}/menu`, { headers: gptbot })).text();
    await (await fetch(`${site}/menu.md`, { headers: gptbot })).text();
    await (await fetch(`${site}/nowhere`, { headers: gptbot })).text();
    await (await fetch(`${site}/menu`, { headers: { 'user-agent': 'Mozilla/5.0 Chrome/141.0' } })).text();
    await (await fetch(`${site}/`, { headers: { 'user-agent': 'Mozilla/5.0 Chrome/141.0', referer: 'https://claude.ai/' } })).text();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(visits).toMatchObject([
      { agent: 'GPTBot', category: 'training', path: '/menu', format: 'html', status: 200 },
      { agent: 'GPTBot', category: 'training', path: '/menu.md', format: 'md', status: 200 },
      { agent: 'GPTBot', category: 'training', path: '/nowhere', format: 'html', status: 404 },
      { agent: 'Claude', category: 'referral', path: '/', format: 'html', status: 200 },
    ]);
    expect(visits[1].bytes).toBeGreaterThan(0);
  });

  it('works mounted in a folder', async () => {
    const site = await start((siteUrl) => bakeryApp(siteUrl, { folder: '/shop' }), '/shop');
    expect(site.endsWith('/shop')).toBe(true);
    expect(await (await fetch(`${site}/menu.md`)).text()).toContain(`url: "${site}/menu"`);
    expect(await (await fetch(`${site}/llms.txt`)).text()).toContain(`(${site}/menu.md)`);
    expect((await fetch(site.replace('/shop', '/llms.txt'))).status).toBe(404);
  });
});

describe('A plain Node.js server', () => {
  it('works with a handler as `next`', async () => {
    const site = await start((siteUrl) => {
      const forAgents = agents({ name: 'Plain', siteUrl, pages: [{ path: '/' }] });
      return (req, res) =>
        forAgents(req, res, () => {
          res.setHeader('content-type', 'text/html');
          res.end(page('Plain', '<h1>Hello from Node</h1>'));
        });
    });
    expect(await (await fetch(`${site}/index.md`)).text()).toContain('# Hello from Node');
    expect((await fetch(`${site}/robots.txt`)).headers.get('content-type')).toContain('text/plain');
    expect((await fetch(`${site}/`)).headers.get('link')).toContain('/index.md>');
  });
});
