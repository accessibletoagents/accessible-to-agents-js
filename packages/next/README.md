# @accessibletoagents/next

Make your Next.js site easy and safe for AI agents to read. One config file, and your site gets:

- **Markdown versions of every page:** `/menu.md`, `/menu?format=md`, or `Accept: text/markdown` at the page's own address. Just the page's own content: no navigation, footer, scripts or forms.
- **`/llms.txt` and `/llms-full.txt`:** an overview of the site with a link to every page's Markdown, and the whole site in one file.
- **`/sitemap.md`:** every page, as a Markdown list.
- **AI crawler rules in `robots.txt`:** allow or block training crawlers, AI search crawlers and agents fetching for a person, each as a group. With [content signals](https://contentsignals.org).
- **Agent search** at `/.well-known/search?q=…`, in Markdown or JSON.
- **A read-only MCP server** at `/mcp`, with `search`, `get-page` and `list-pages` tools.
- **A read-only A2A agent** at `/a2a`, described at `/.well-known/agent-card.json`.
- **An RSL licence** (`/license.xml`), an **API catalog** (`/.well-known/api-catalog`), and an **Agent Skill** (`/.well-known/agent-skills/`).
- **A `Link` header on every page** pointing agents to its Markdown.

Every feature has its own switch. It's the free [Accessible to Agents](https://accessibletoagents.com) WordPress plugin, for Next.js. **See it running:** [accessibletoagents.com/demo/nextjs](https://accessibletoagents.com/demo/nextjs).

Works with the App Router on Next.js 14.2, 15 and 16.

## Install

```sh
npm install @accessibletoagents/next
```

Then add three files.

**`agents.config.ts`** at your project's root:

```ts
import { defineConfig } from '@accessibletoagents/next';

export default defineConfig({
  name: 'Harbour Bakery',
  description: 'A small bakery by the harbour: bread, cakes and coffee, baked every morning.',
  siteUrl: 'https://harbourbakery.com',
});
```

**`proxy.ts`** at your project's root. On Next.js 14 and 15, name it `middleware.ts` and write `export const middleware` in place of `export const proxy`:

```ts
import { agentsProxy } from '@accessibletoagents/next';
import agentsConfig from './agents.config';

export const proxy = agentsProxy(agentsConfig);

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
```

Already have a proxy? Pass it in. It runs for every request that isn't for agents:

```ts
export const proxy = agentsProxy(agentsConfig, yourProxy);
```

**`app/accessible-to-agents/[[...path]]/route.ts`**:

```ts
import { agentsRoute } from '@accessibletoagents/next/route';
import agentsConfig from '../../../agents.config';

export const { GET, POST, HEAD } = agentsRoute(agentsConfig);
```

That's it. Try `/llms.txt`, or any page with `.md` on the end.

## Configuration

Every option, with its default, is in the [configuration reference](https://github.com/accessibletoagents/accessible-to-agents-js/tree/main/packages/core#configuration): which pages to include or leave out, crawler rules, content signals, the licence, and a switch for each feature.

## Notes for Next.js

- **Pages:** the package lists your pages from `/sitemap.xml` (Next.js makes one from `app/sitemap.ts`), or set `pages` in the config.
- **robots.txt:** the package serves `/robots.txt`. If you have `app/robots.ts` or `public/robots.txt`, remove it or set `robots: false`.
- **On Vercel** you can leave out `siteUrl`: the package uses your production domain. The proxy runs before Vercel's cache, so agents and browsers get the right answers from the same address.
- **A site in a folder** (`basePath`): put the folder in `siteUrl` too, e.g. `https://example.com/shop`.
- **Self-hosted behind an HTTPS proxy** (nginx and the like): start Next.js without `-H`, or with `-H localhost` or `-H 0.0.0.0`. With `-H` set to an IP address such as `127.0.0.1`, Next.js sends middleware rewrites back to itself over HTTPS, and they fail. That happens to any middleware rewrite, not just this package's.
- **The `<link>` tag:** the proxy sends each page's Markdown address as a `Link` header. To put it in the HTML too:

  ```ts
  import { markdownAlternate } from '@accessibletoagents/next';

  export const metadata = { alternates: markdownAlternate('/menu') };
  ```
- **Counting agents' visits** (`insights`): the proxy runs before the page is made, so it can't tell when a page turns out to be missing: an AI bot asking for a page that doesn't exist is counted too. Visits are sent with the proxy's `waitUntil`.

## How it works

When an agent asks for `/menu.md`, the proxy sends the request to the route handler, which fetches `/menu` from your own site, as a visitor would see it, takes its main content and converts it to Markdown. So it works however your pages are made (MDX, a CMS, a database), with nothing else to set up. The proxy itself stays small (no Markdown converter), which matters on Next.js 14 and 15, where middleware runs in the Edge runtime. [More on how it works](https://github.com/accessibletoagents/accessible-to-agents-js/tree/main/packages/core#how-it-works), including `siteUrl`, `robots.txt` and caches.

## Licence

MIT. Made by [Danny The Dev](https://accessibletoagents.com).
