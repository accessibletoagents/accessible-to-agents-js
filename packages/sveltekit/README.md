# @accessibletoagents/sveltekit

Make your SvelteKit site easy and safe for AI agents to read. One config file and a hook, and your site gets:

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

It's the free [Accessible to Agents](https://accessibletoagents.com) WordPress plugin, for SvelteKit. Tested with SvelteKit 3.6 and a server adapter; it uses the `handle` hook, which SvelteKit 2 shares. **See it running:** [accessibletoagents.com/demo/sveltekit](https://accessibletoagents.com/demo/sveltekit).

## Install

```sh
npm install @accessibletoagents/sveltekit
```

**`agents.config.ts`** at your project's root:

```ts
import { defineConfig } from '@accessibletoagents/sveltekit';

export default defineConfig({
  name: 'Harbour Bakery',
  description: 'A small bakery by the harbour: bread, cakes and coffee, baked every morning.',
  siteUrl: 'https://harbourbakery.com',
});
```

**`src/hooks.server.ts`**:

```ts
import { agentsHandle } from '@accessibletoagents/sveltekit';
import agentsConfig from '../agents.config';

export const handle = agentsHandle(agentsConfig);
```

Already have a `handle` hook? Combine them with SvelteKit's `sequence()`:

```ts
import { sequence } from '@sveltejs/kit/hooks';

export const handle = sequence(agentsHandle(agentsConfig), yourHandle);
```

That's it. Try `/llms.txt`, or any page with `.md` on the end.

## Configuration

Every option, with its default, is in the [configuration reference](https://github.com/accessibletoagents/accessible-to-agents-js/tree/main/packages/core#configuration): which pages to include or leave out, crawler rules, content signals, the licence, and a switch for each feature.

## Notes for SvelteKit

- **A server adapter:** the hook runs on the server (`adapter-node`, Vercel, Netlify, …). Pages prerendered to static files never reach it.
- **Pages:** the package lists your pages from `/sitemap.xml`, or set `pages` in the config.
- **A site in a folder** (`paths.base`): put the folder in `siteUrl` too, e.g. `https://example.com/shop`.
- **MCP and A2A clients** post JSON, which SvelteKit accepts. SvelteKit's own protection refuses cross-site *form* posts before any hook runs, so a test with `curl -d` needs `-H 'content-type: application/json'`.
- **Counting agents' visits** (`insights`): pages you prerender (`export const prerender = true`) are served as files, without the `handle` hook, so visits to them aren't counted.

## How it works

When an agent asks for `/menu.md`, the package fetches `/menu` from your own site, as a visitor would see it, takes its main content and converts it to Markdown. So it works however your pages are made, with nothing else to set up. [More on how it works](https://github.com/accessibletoagents/accessible-to-agents-js/tree/main/packages/core#how-it-works), including `siteUrl`, sites in a folder, `robots.txt` and caches.

## Licence

MIT. Made by [Danny The Dev](https://accessibletoagents.com).
