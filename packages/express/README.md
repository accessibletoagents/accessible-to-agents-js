# @accessibletoagents/express

Make your Express site easy and safe for AI agents to read. One middleware, and your site gets:

- **Markdown versions of every page:** `/menu.md`, `/menu?format=md`, or `Accept: text/markdown` at the page's own address. Just the page's own content: no navigation, footer, scripts or forms.
- **`/llms.txt` and `/llms-full.txt`:** an overview of the site with a link to every page's Markdown, and the whole site in one file.
- **`/sitemap.md`:** every page, as a Markdown list.
- **AI crawler rules in `robots.txt`:** allow or block training crawlers, AI search crawlers and agents fetching for a person, each as a group. With [content signals](https://contentsignals.org).
- **Agent search** at `/.well-known/search?q=…`, in Markdown or JSON.
- **A read-only MCP server** at `/mcp`, with `search`, `get-page` and `list-pages` tools.
- **A read-only A2A agent** at `/a2a`, described at `/.well-known/agent-card.json`.
- **An RSL licence** (`/license.xml`), an **API catalog** (`/.well-known/api-catalog`), and an **Agent Skill** (`/.well-known/agent-skills/`).
- **A `Link` header on every page** pointing agents to its Markdown.

Every feature has its own switch.

It's the free [Accessible to Agents](https://accessibletoagents.com) WordPress plugin, for Express. Tested with Express 4 and 5, and a plain Node.js server: it works with anything that takes `(req, res, next)` middleware. **See it running:** [accessibletoagents.com/demo/express](https://accessibletoagents.com/demo/express).

## Install

```sh
npm install @accessibletoagents/express
```

```js
import express from 'express';
import { agents } from '@accessibletoagents/express';

const app = express();

app.use(agents({
  name: 'Harbour Bakery',
  description: 'A small bakery by the harbour: bread, cakes and coffee, baked every morning.',
  siteUrl: 'https://harbourbakery.com',
}));

// …your routes, after it.
```

Put it before your routes, so it can answer agents first. That's it. Try `/llms.txt`, or any page with `.md` on the end.

**A plain Node.js server**, or Connect, Polka and the like:

```js
import http from 'node:http';
import { agents } from '@accessibletoagents/express';

const forAgents = agents(config);
http.createServer((req, res) => forAgents(req, res, () => yourHandler(req, res))).listen(3000);
```

## Configuration

Every option, with its default, is in the [configuration reference](https://github.com/accessibletoagents/accessible-to-agents-js/tree/main/packages/core#configuration): which pages to include or leave out, crawler rules, content signals, the licence, and a switch for each feature.

## Notes for Express

- **Pages:** the package lists your pages from `/sitemap.xml`, or set `pages` in the config (`pages: [{ path: '/' }, { path: '/menu' }]`). Many Express sites have no sitemap, so `pages` is the usual choice.
- **Body parsers:** it reads MCP and A2A posts whether or not `express.json()` runs before it.
- **Mounted in a folder** (`app.use('/shop', router)`): put the folder in `siteUrl` too, e.g. `https://example.com/shop`.
- **Counting agents' visits** (`insights`): a visit is counted once the response has been sent, and only for HTML pages that loaded (not 404s or errors).

## How it works

When an agent asks for `/menu.md`, the package fetches `/menu` from your own site, as a visitor would see it, takes its main content and converts it to Markdown. So it works however your pages are made, with nothing else to set up. [More on how it works](https://github.com/accessibletoagents/accessible-to-agents-js/tree/main/packages/core#how-it-works), including `siteUrl`, sites in a folder, `robots.txt` and caches.

## Licence

MIT. Made by [Danny The Dev](https://accessibletoagents.com).
