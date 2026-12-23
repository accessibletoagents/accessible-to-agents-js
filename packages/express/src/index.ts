/**
 * @accessibletoagents/express: Accessible to Agents for Express, and any
 * Node.js server that takes (req, res, next) middleware (Connect, Polka).
 *
 *   import express from 'express';
 *   import { agents } from '@accessibletoagents/express';
 *
 *   const app = express();
 *   app.use(agents({ name: 'Harbour Bakery', siteUrl: 'https://harbourbakery.com' }));
 *
 * Put it before your routes. It answers what agents ask for (llms.txt,
 * /page.md, Accept: text/markdown, /mcp, /.well-known/…) and adds a Link
 * header to every other response so agents find each page's Markdown.
 *
 * A plain Node.js server:
 *
 *   const forAgents = agents(config);
 *   http.createServer((req, res) => forAgents(req, res, () => yourHandler(req, res)));
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createAgents, siteOrigin, siteUrlMissing, type AgentsConfig } from '@accessibletoagents/core';

export { defineConfig, type AgentsConfig } from '@accessibletoagents/core';

/** The most an agent's POST (to /mcp or /a2a) may send. */
const MAX_BODY_BYTES = 1_000_000;

/** What Express adds to Node's request; all optional, so a plain Node request works too. */
type NodeRequest = IncomingMessage & { originalUrl?: string; protocol?: string; body?: unknown };

/** The visitor's address as Express sees it (req.ip honours "trust proxy"), for checking bots' IP ranges only. */
function clientAddress(req: NodeRequest): string | null {
  return (req as NodeRequest & { ip?: string }).ip ?? req.socket?.remoteAddress ?? null;
}

export function agents(config: AgentsConfig) {
  const instance = createAgents(config);

  return async function accessibleToAgents(req: NodeRequest, res: ServerResponse, next: (error?: unknown) => void): Promise<void> {
    try {
      const url = requestUrl(req);
      const headers = toHeaders(req);
      const asked = new Request(url, { method: req.method, headers });
      const route = instance.match(asked);

      if (!route) {
        // An AI agent's visit (only with `insights` set up), counted once the page has been sent.
        if (instance.config.insights.enabled) {
          res.once('finish', () => {
            const contentType = res.getHeader('content-type');
            const visit = instance.visit(asked, null, { status: res.statusCode, contentType: contentType === undefined ? null : String(contentType), contentLength: Number(res.getHeader('content-length')) || null });
            if (visit) {
              instance.report(visit, asked, undefined, clientAddress(req));
            }
          });
        }
        // An ordinary page: point agents to its Markdown, then carry on.
        for (const [name, value] of Object.entries(instance.pageHeaders(new Request(url)))) {
          const existing = res.getHeader(name);
          if (name === 'vary' && existing) {
            res.setHeader('vary', `${existing}, Accept`);
          } else if (existing === undefined) {
            res.setHeader(name, value);
          }
        }
        next();
        return;
      }

      const origin = siteOrigin(instance.config, new URL(url).origin);
      const body = req.method === 'POST' ? await readBody(req) : undefined;
      const response = origin
        ? await instance.handle(new Request(url, { method: req.method, headers, body }), route, origin)
        : siteUrlMissing();
      await send(response, res);
      const visit = instance.visit(asked, route, { status: response.status, contentType: response.headers.get('content-type'), contentLength: Number(response.headers.get('content-length')) || null });
      if (visit) {
        instance.report(visit, asked, undefined, clientAddress(req));
      }
    } catch (error) {
      next(error);
    }
  };
}

/** The full address of the request, including any folder Express mounted this under. */
function requestUrl(req: NodeRequest): string {
  const protocol = req.protocol ?? ((req.socket as { encrypted?: boolean }).encrypted ? 'https' : 'http');
  return `${protocol}://${req.headers.host ?? 'localhost'}${req.originalUrl ?? req.url ?? '/'}`;
}

function toHeaders(req: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value !== undefined) {
      headers.set(name, Array.isArray(value) ? value.join(', ') : value);
    }
  }
  return headers;
}

/**
 * The POST body as text: read from the request, or, when a body parser
 * (express.json(), express.text()) has already read it, taken from req.body.
 */
async function readBody(req: NodeRequest): Promise<string> {
  if (req.readableEnded) {
    if (typeof req.body === 'string') {
      return req.body;
    }
    return Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body ?? null);
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new Error('Request body too large');
    }
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function send(response: Response, res: ServerResponse): Promise<void> {
  res.statusCode = response.status;
  response.headers.forEach((value, name) => res.setHeader(name, value));
  res.end(response.body ? Buffer.from(await response.arrayBuffer()) : undefined);
}
