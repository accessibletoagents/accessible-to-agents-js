# Accessible to Agents for JavaScript

Make websites easy and safe for AI agents to read: Markdown pages, llms.txt, AI crawler rules, agent search, an MCP server and an A2A agent. The JavaScript version of the free [Accessible to Agents](https://accessibletoagents.com) WordPress plugin.

| Package | For | Demo |
|---|---|---|
| [`@accessibletoagents/next`](packages/next) | Next.js | [/demo/nextjs](https://accessibletoagents.com/demo/nextjs) |
| [`@accessibletoagents/astro`](packages/astro) | Astro | [/demo/astro](https://accessibletoagents.com/demo/astro) |
| [`@accessibletoagents/nuxt`](packages/nuxt) | Nuxt | [/demo/nuxt](https://accessibletoagents.com/demo/nuxt) |
| [`@accessibletoagents/sveltekit`](packages/sveltekit) | SvelteKit | [/demo/sveltekit](https://accessibletoagents.com/demo/sveltekit) |
| [`@accessibletoagents/express`](packages/express) | Express and any Node.js server | [/demo/express](https://accessibletoagents.com/demo/express) |
| [`@accessibletoagents/core`](packages/core) | The engine, with no framework: web `Request` in, `Response` out. Also has the [configuration reference](packages/core#configuration). | |

`examples/` has the demo sites: the same small bakery (`examples/shared/bakery.json`) built with each framework.

## Working on it

```sh
npm install
npm run build        # Every package, core first.
npm test             # The core's and the Express package's tests.
```

The examples aren't part of the workspace (their frameworks need different versions of the same tools). Each is built on its own, from the packed packages, as a user would install them.

MIT licence.
