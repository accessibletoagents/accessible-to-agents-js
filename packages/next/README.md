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

Every feature has its own switch. It's the free [Accessible to Agents](https://accessibletoagents.com) WordPress plugin, for Next.js.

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

```ts
defineConfig({
  name: 'Harbour Bakery',               // Required.
  description: '…',                     // Top of llms.txt and the agent cards.
  siteUrl: 'https://harbourbakery.com', // Your public address. See "siteUrl" below.
  organization: 'Harbour Bakery Ltd',   // Who runs the site. Defaults to name.
  language: 'en',                       // When your pages don't say (<html lang>).

  pages: [{ path: '/menu', title: 'Menu' }], // Default: every page in /sitemap.xml.
  exclude: ['/api', '/admin'],          // Paths agents never get (prefixes). This is the default.
  maxPages: 100,                        // Pages read for llms.txt and search.

  markdown: {
    enabled: true,
    contentSelector: '#content',        // Default: <main>, else <article>, else <body> minus header/nav/footer.
    remove: ['.newsletter-signup'],     // More to leave out of the Markdown.
  },
  llmsTxt: true,
  sitemapMd: true,

  robots: { training: 'block', search: 'allow', user: 'allow', extra: ['Disallow: /drafts/'] },
  // robots: false,                     // If you make your own robots.txt.
  contentSignals: { search: true, aiInput: true, aiTrain: false },
  licence: { permits: ['ai-all'], payment: 'attribution' },

  search: true,
  mcp: true,
  a2a: true,
  apiCatalog: true,
  agentSkill: true,

  cacheSeconds: 300,                    // How long built Markdown and search data are kept.
});
```

Anything you leave out gets its default, and every feature is on unless you switch it off.

## How it works

Your pages' Markdown is made from the pages themselves. When an agent asks for `/menu.md`, the package fetches `/menu` from your own site, as a visitor would see it, takes its main content and converts it. That works however your content is made (MDX, a CMS, a database), with nothing else to set up. Results are kept for `cacheSeconds` and sent with `s-maxage`, so a CDN (Vercel's included) keeps them too.

The list of pages comes from your `/sitemap.xml` (Next.js makes one from `app/sitemap.ts`), or from `pages` in the config.

To leave part of a page out of the Markdown, add `data-agents-skip` to it. `aria-hidden` decoration is left out too.

### siteUrl

The package fetches your pages from `siteUrl`. In production it never uses the address a request arrived on, because a request's `Host` header can say anything. On Vercel it falls back to your production domain. Anywhere else, set `siteUrl` (an environment variable is fine): until you do, the agent addresses answer with a message saying so, and the rest of your site carries on as normal. In development, the address you're browsing on is used.

### robots.txt

The package serves `/robots.txt`. If you have `app/robots.ts` or `public/robots.txt`, either remove it or set `robots: false`. To keep your own rules and add the AI crawlers' groups, put them in `robots.extra`.

### Caches in front of your site

Agents asking for `Accept: text/markdown` at a page's normal address get Markdown, so a cache in front of your site must tell them apart from browsers. On Vercel this just works: the proxy runs before the cache. Behind another CDN, either make it vary on `Accept` or let agents use the `.md` addresses (which `llms.txt` and the `Link` headers point to).

### The `<link>` tag

The proxy sends each page's Markdown address as a `Link` header. To put it in the HTML too:

```ts
import { markdownAlternate } from '@accessibletoagents/next';

export const metadata = { alternates: markdownAlternate('/menu') };
```

## Licence

MIT. Made by [Danny The Dev](https://accessibletoagents.com).
