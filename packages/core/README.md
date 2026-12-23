# @accessibletoagents/core

The engine behind the Accessible to Agents packages: make any website easy and safe for AI agents to read. It works with web-standard `Request` and `Response`, so it isn't tied to a framework.

**Install your framework's package instead:** it does everything below for you.

| Framework (tested with) | Package |
|---|---|
| Next.js (14.2, 15, 16) | [`@accessibletoagents/next`](https://www.npmjs.com/package/@accessibletoagents/next) |
| Astro (7.5) | [`@accessibletoagents/astro`](https://www.npmjs.com/package/@accessibletoagents/astro) |
| Nuxt (4.7) | [`@accessibletoagents/nuxt`](https://www.npmjs.com/package/@accessibletoagents/nuxt) |
| SvelteKit (3.6) | [`@accessibletoagents/sveltekit`](https://www.npmjs.com/package/@accessibletoagents/sveltekit) |
| Express (4, 5) and any Node.js server | [`@accessibletoagents/express`](https://www.npmjs.com/package/@accessibletoagents/express) |

Live demos of each: [accessibletoagents.com/demo](https://accessibletoagents.com/demo).

## What your site gets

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

## Configuration

The same for every framework. Put it in `agents.config.ts` and pass it to your framework's package:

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

  insights: {                           // Counting AI agents' visits. Off until you give onVisit or key.
    onVisit: (visit) => console.log(visit),
    key: process.env.ATA_INSIGHTS_KEY,  // Accessible to Agents Insights (see below).
    referrals: true,                    // Count people sent by an AI assistant.
  },
});
```

Anything you leave out gets its default, and every feature is on unless you switch it off.

## How it works

Your pages' Markdown is made from the pages themselves. When an agent asks for `/menu.md`, the package fetches `/menu` from your own site, as a visitor would see it, takes its main content and converts it. That works however your content is made (MDX, a CMS, a database), with nothing else to set up. Results are kept for `cacheSeconds` and sent with `s-maxage`, so a CDN keeps them too.

The list of pages comes from your `/sitemap.xml`, or from `pages` in the config.

To leave part of a page out of the Markdown, add `data-agents-skip` to it. `aria-hidden` decoration is left out too.

### siteUrl

The package fetches your pages from `siteUrl`. In production it never uses the address a request arrived on, because a request's `Host` header can say anything. On Vercel it falls back to your production domain. Anywhere else, set `siteUrl` (an environment variable is fine): until you do, the agent addresses answer with a message saying so, and the rest of your site carries on as normal. In development, the address you're browsing on is used.

### A site in a folder

If your site lives in a folder (`https://example.com/shop`), put the folder in `siteUrl`: `siteUrl: 'https://example.com/shop'`. Every address agents get is then inside it (`/shop/llms.txt`, `/shop/menu.md`), and the rest of the domain is left alone. (Agents look for `robots.txt` and `/.well-known/` files at the root of a domain, so those only take full effect for a site at the root.)

### robots.txt

The package serves `/robots.txt`. If your site already has one, either remove it or set `robots: false`. To keep your own rules and add the AI crawlers' groups, put them in `robots.extra`.

### Caches in front of your site

Agents asking for `Accept: text/markdown` at a page's normal address get Markdown, so a cache in front of your site must tell them apart from browsers. Markdown answers say `Vary: Accept`; if your CDN ignores that, let agents use the `.md` addresses (which `llms.txt` and the `Link` headers point to).

### Counting AI agents' visits

With `insights` set up, each visit by an AI agent becomes a `visit`:

```ts
{ agent: 'GPTBot', category: 'training', path: '/menu', format: 'md' }
```

- **Counted:** known AI bots (the same list as the robots.txt groups) reading a page, its Markdown, `llms.txt`, `llms-full.txt`, `sitemap.md` or `robots.txt` (`category` is `training`, `search` or `user`); any other client fetching Markdown or those text files (`agent`, named by the first word of its User-Agent, such as `curl`, else "Other agent"); search engines' crawlers, Googlebot and Bingbot, reading a page or its Markdown (`search-engine`: Google's and Microsoft's AI fetch pages through them, so Gemini's research shows up as Googlebot; never written into `robots.txt`, and Insights counts them apart from AI agents and outside your plan's daily limit); and, with `referrals` on, people arriving from an AI assistant such as ChatGPT or Perplexity (`referral`).
- **Never counted:** people's ordinary visits, other crawlers, search engines reading `robots.txt`, images and other files, and prefetches.
- **Never part of a visit:** IP addresses, cookies, or the full User-Agent.

When they're known, a visit also has:

- `status`: the response's status. Pages that fail count too (a 404 shows which missing pages agents ask for).
- `bytes`: the size of what was sent, for comparing Markdown with HTML.
- `robots: 'blocked'`: a crawler read a page the `robots.txt` this package writes tells it not to.
- `verified`: `true` or `false` when the bot's company publishes the IP addresses it crawls from (OpenAI, Perplexity, Google, Apple, Common Crawl, DuckDuckGo). The check runs on your server, against lists from Insights; the visitor's address is never sent. Absent for bots that publish none.
- `country`: two letters, when your host adds it (Cloudflare, Vercel, CloudFront).

A question an agent asks through `/.well-known/search`, the MCP server or the A2A agent is a visit with `format: 'api'` and a `query`: `{ source: 'search' | 'mcp' | 'a2a', tool, text, results }`. Email addresses and long numbers in the text are masked as `[email]` and `[number]` before it leaves your site.

`onVisit` gets each visit, after the response has gone, to send wherever you like. With `key`, visits also go to [Accessible to Agents Insights](https://accessibletoagents.com/insights), which keeps them and shows them: which agents read which pages, what failed for them, how many got Markdown, bots that aren't who they say, the questions agents asked, and who arrived from AI assistants, with suggestions from what it finds. It's a paid service with a free plan. Visits are sent after the response (with `waitUntil` on Vercel, Netlify and Cloudflare), with a two-second limit, and a problem reaching it never affects your site. Over your plan's daily limit, sending stops until the next day.

Only requests that reach your app are counted: a page a CDN serves as a static file, without running your app, isn't seen by the package.

## Another framework

```ts
import { createAgents, siteOrigin } from '@accessibletoagents/core';

const agents = createAgents({ name: 'Harbour Bakery', siteUrl: 'https://harbourbakery.com' });

// Early in handling each request:
const route = agents.match(request);
if (route) {
  return agents.handle(request, route, siteOrigin(agents.config, new URL(request.url).origin) ?? undefined);
}

// Otherwise serve the page as usual, and add agents.pageHeaders(request) to its response.

// Counting visits (only with `insights` set up), once you have the response:
const visit = agents.visit(request, route, {
  status: response.status,
  contentType: response.headers.get('content-type'),
  contentLength: Number(response.headers.get('content-length')) || null,
});
if (visit) {
  // waitUntil: the platform's, if it has one. ip: the visitor's address if your framework knows it
  // (else it's read from the usual proxy headers), used only to check a bot's published IP ranges.
  agents.report(visit, request, waitUntil, ip);
}
// Questions agents ask through search, MCP and A2A are counted by handle(): pass it waitUntil as its fourth argument.
```

The site's own pages are fetched to make their Markdown, with the header `x-accessible-to-agents: fetch`. `match()` returns null for those requests, so they're served as ordinary pages. For edge runtimes, `@accessibletoagents/core/router` has `createRouter()` (just `match`, `pageHeaders`, `visit` and `report`) without the Markdown converter.

## Licence

MIT. Made by [Danny The Dev](https://accessibletoagents.com).
