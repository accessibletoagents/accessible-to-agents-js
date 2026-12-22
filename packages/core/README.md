# @accessibletoagents/core

The engine behind [`@accessibletoagents/next`](https://www.npmjs.com/package/@accessibletoagents/next): make any website easy and safe for AI agents to read. It works with web-standard `Request` and `Response`, so it isn't tied to a framework.

**Using Next.js? Install `@accessibletoagents/next` instead.** It does everything below for you.

It gives a site:

- Markdown versions of its pages (`/page.md`, `?format=md`, `Accept: text/markdown`)
- `/llms.txt`, `/llms-full.txt` and `/sitemap.md`
- AI crawler rules in `robots.txt`, with content signals
- agent search at `/.well-known/search`
- a read-only MCP server (`/mcp`) and A2A agent (`/a2a`)
- an RSL licence, an API catalog and an Agent Skill

## Use it in another framework

```ts
import { createAgents } from '@accessibletoagents/core';

const agents = createAgents({ name: 'Harbour Bakery', siteUrl: 'https://harbourbakery.com' });

// Early in handling each request:
const route = agents.match(request);
if (route) {
  return agents.handle(request, route);
}

// Otherwise serve the page as usual, and add agents.pageHeaders(request) to its response.
```

The site's own pages are fetched (from `siteUrl`) to make their Markdown, with the header `x-accessible-to-agents: fetch`. `match()` returns null for those requests, so serve them as ordinary pages.

The configuration is the same as for the Next.js package: see its README.

## Licence

MIT. Made by [Danny The Dev](https://accessibletoagents.com).
