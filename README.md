# Accessible to Agents for JavaScript

Make websites easy and safe for AI agents to read: Markdown pages, llms.txt, AI crawler rules, agent search, an MCP server and an A2A agent. The JavaScript version of the free [Accessible to Agents](https://accessibletoagents.com) WordPress plugin.

| Package | What it is |
|---|---|
| [`@accessibletoagents/next`](packages/next) | For Next.js. What most people install. |
| [`@accessibletoagents/core`](packages/core) | The engine, with no framework: web `Request` in, `Response` out. Other frameworks' packages wrap it. |

`examples/next-site` is a small Next.js 16 site using the Next.js package.

## Working on it

```sh
npm install
npm run build        # Both packages, core first.
npm test             # The core's tests.

cd examples/next-site
SITE_URL=http://localhost:3210 npx next build && SITE_URL=http://localhost:3210 npx next start -p 3210
curl localhost:3210/llms.txt
```

The example site bundles the packages when it's built: rebuild it after changing them.

MIT licence.
