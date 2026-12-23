# @accessibletoagents/astro

Make your Astro site easy and safe for AI agents to read. One config file and a middleware, and your site gets:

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

It's the free [Accessible to Agents](https://accessibletoagents.com) WordPress plugin, for Astro. Tested with Astro 7.5, rendering on demand (a server adapter and `output: 'server'`); it uses Astro's middleware API, which Astro 4 to 6 share. **See it running:** [accessibletoagents.com/demo/astro](https://accessibletoagents.com/demo/astro).

## Install

```sh
npm install @accessibletoagents/astro
```

**`agents.config.ts`** at your project's root:

```ts
import { defineConfig } from '@accessibletoagents/astro';

export default defineConfig({
  name: 'Harbour Bakery',
  description: 'A small bakery by the harbour: bread, cakes and coffee, baked every morning.',
  siteUrl: 'https://harbourbakery.com',
});
```

**`src/middleware.ts`**:

```ts
import { agentsMiddleware } from '@accessibletoagents/astro';
import agentsConfig from '../agents.config';

export const onRequest = agentsMiddleware(agentsConfig);
```

Already have middleware? Combine them with Astro's `sequence()`:

```ts
import { sequence } from 'astro:middleware';

export const onRequest = sequence(agentsMiddleware(agentsConfig), yourMiddleware);
```

That's it. Try `/llms.txt`, or any page with `.md` on the end.

## Configuration

Every option, with its default, is in the [configuration reference](https://github.com/accessibletoagents/accessible-to-agents-js/tree/main/packages/core#configuration): which pages to include or leave out, crawler rules, content signals, the licence, and a switch for each feature.

## Notes for Astro

- **Rendering on demand:** Astro runs middleware on requests only for pages rendered on demand, so the site needs a server adapter (`@astrojs/node`, Vercel, Netlify, …) and `output: 'server'`. A fully static Astro site never reaches the middleware.
- **Pages:** the package lists your pages from `/sitemap.xml` (add `@astrojs/sitemap`), or set `pages` in the config.
- **A site in a folder** (Astro's `base`): put the folder in `siteUrl` too, e.g. `https://example.com/blog`.
- **Counting agents' visits** (`insights`): pages you prerender (`export const prerender = true`, or `output: 'static'`) are served as files, without the middleware, so visits to them aren't counted.

## How it works

When an agent asks for `/menu.md`, the package fetches `/menu` from your own site, as a visitor would see it, takes its main content and converts it to Markdown. So it works however your pages are made, with nothing else to set up. [More on how it works](https://github.com/accessibletoagents/accessible-to-agents-js/tree/main/packages/core#how-it-works), including `siteUrl`, sites in a folder, `robots.txt` and caches.

## Licence

MIT. Made by [Danny The Dev](https://accessibletoagents.com).
