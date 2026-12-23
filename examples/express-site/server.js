/**
 * The demo bakery on Express. PORT and BASE_PATH (a folder, like
 * /demo/express) and SITE_URL (the public address, with the folder) come
 * from the environment.
 */
import express from 'express';
import { readFileSync } from 'node:fs';
import { agents } from '@accessibletoagents/express';

const bakery = JSON.parse(readFileSync(new URL('../shared/bakery.json', import.meta.url), 'utf8'));
const css = readFileSync(new URL('../shared/demo.css', import.meta.url), 'utf8');
const port = Number(process.env.PORT ?? 3213);
const base = process.env.BASE_PATH ?? '';

const site = express.Router();

// Accessible to Agents: before the pages, so it can answer agents first.
site.use(agents({
  name: bakery.name,
  description: bakery.description,
  siteUrl: process.env.SITE_URL,
  // Express has no sitemap of its own, so list the pages here.
  pages: bakery.pages.map((page) => ({ path: page.path })),
  robots: { training: 'block' },
  contentSignals: { aiTrain: false },
  // Accessible to Agents Insights: counts AI agents' visits, only when a key is set.
  insights: process.env.ATA_INSIGHTS_KEY
    ? { key: process.env.ATA_INSIGHTS_KEY, endpoint: process.env.ATA_INSIGHTS_ENDPOINT }
    : undefined,
}));

site.get('/demo.css', (req, res) => res.type('css').send(css));

for (const page of bakery.pages) {
  site.get(page.path, (req, res) => res.send(renderPage(page)));
}

const app = express();
app.use(base || '/', site);
app.listen(port, () => console.log(`Demo bakery on http://localhost:${port}${base}/`));

// ---- The pages' HTML ------------------------------------------------------

function escape(text) {
  return String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}

function renderPage(page) {
  const title = page.path === '/' ? page.title : `${page.title} – ${bakery.name}`;
  const markdown = base + (page.path === '/' ? '/index.md' : `${page.path}.md`);
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<meta name="description" content="${escape(page.description)}">
<link rel="stylesheet" href="${base}/demo.css">
</head>
<body>
<aside class="demo-bar">
  <p><strong>Demo:</strong> an Express site using <code>@accessibletoagents/express</code>. The bakery isn’t real. <a href="https://accessibletoagents.com/demo">All demos</a></p>
  <p>See it as an agent: <a href="${markdown}">This page as Markdown</a><a href="${base}/llms.txt">llms.txt</a><a href="${base}/.well-known/search?q=gluten+free">Search “gluten free”</a><a href="${base}/sitemap.md">sitemap.md</a><a href="${base}/robots.txt">robots.txt</a><a href="${base}/.well-known/agent-card.json">Agent card</a></p>
</aside>
<header class="site">
  <a class="logo" href="${base}/">${escape(bakery.name)}</a>
  <nav>${bakery.nav.map((item) => `<a href="${base}${item.path}">${escape(item.label)}</a>`).join('')}</nav>
</header>
<main>
${page.blocks.map(renderBlock).join('\n')}
</main>
<footer class="site"><p>© Harbour Bakery, a made-up bakery for this demo · Sign up to our newsletter for weekly specials.</p></footer>
</body>
</html>`;
}

function renderBlock(block) {
  switch (block.type) {
    case 'h1': return `<h1>${escape(block.text)}</h1>`;
    case 'h2': return `<h2>${escape(block.text)}</h2>`;
    case 'p': return `<p>${escape(block.text)}</p>`;
    case 'ul': return `<ul>${block.items.map((item) => `<li>${escape(item)}</li>`).join('')}</ul>`;
    case 'table':
      return `<table><thead><tr>${block.head.map((cell) => `<th>${escape(cell)}</th>`).join('')}</tr></thead>`
        + `<tbody>${block.rows.map((row) => `<tr>${row.map((cell) => `<td>${escape(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    case 'faq': return block.items.map((item) => `<details><summary>${escape(item.q)}</summary><p>${escape(item.a)}</p></details>`).join('');
    case 'decoration': return `<div class="decoration" aria-hidden="true">${escape(block.text)}</div>`;
    case 'links': return `<p>${block.items.map((item) => `<a href="${base}${item.path}">${escape(item.text)}</a>`).join(' · ')}</p>`;
    case 'form': return '<form class="order"><label>Order ahead <input name="order"></label><button type="button">Send</button></form>';
    default: return '';
  }
}
