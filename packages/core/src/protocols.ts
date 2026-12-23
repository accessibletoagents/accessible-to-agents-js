/**
 * The read-only MCP server (/mcp) and A2A agent (/a2a). Both answer one
 * JSON-RPC 2.0 message per request, straight away, and keep nothing between
 * requests: no sessions, no tasks.
 *
 * MCP tools: search, get-page and list-pages.
 * A2A: SendMessage (protocol 1.0) and message/send (0.3). A message that is
 * one of the site's addresses gets that page's Markdown; anything else is
 * searched for.
 */
import { MCP_PROTOCOL_VERSIONS, slug } from './discovery.js';
import { resultsMarkdown, search } from './search.js';
import type { Site } from './site.js';
import type { VisitQuery } from './visits.js';

type JsonRpcId = string | number | null;

interface JsonRpcMessage {
  jsonrpc?: unknown;
  id?: unknown;
  method?: unknown;
  params?: unknown;
}

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

// ---- MCP ----

/** Told about each question an agent asks, for Insights. */
export type QueryNote = (query: VisitQuery) => void;

export async function handleMcp(request: Request, site: Site, note: QueryNote = () => {}): Promise<Response> {
  if (request.method === 'GET') {
    // This server never sends anything by itself.
    return new Response(null, { status: 405, headers: { allow: 'POST' } });
  }
  const message = await readMessage(request);
  if (!message) {
    return rpcError(null, -32600, 'Invalid request: send one JSON-RPC 2.0 message.', 400);
  }
  // A notification (no id) gets no answer.
  if (!('id' in message)) {
    return new Response(null, { status: 202 });
  }
  const id = safeId(message.id);
  const params = isObject(message.params) ? message.params : {};
  const config = site.config;

  switch (message.method) {
    case 'initialize': {
      const asked = typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
      return rpcResult(id, {
        protocolVersion: MCP_PROTOCOL_VERSIONS.includes(asked) ? asked : MCP_PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: slug(config.name), title: config.name, version: '1.0.0' },
        instructions: `Search ${config.name} with the search tool, then read a page with get-page. Read-only.`,
      });
    }
    case 'ping':
      return rpcResult(id, {});
    case 'tools/list':
      return rpcResult(id, { tools: mcpTools(site) });
    case 'tools/call':
      return callTool(id, params, site, note);
    default:
      return rpcError(id, -32601, 'Method not found.');
  }
}

function mcpTools(site: Site): object[] {
  const readOnly = { readOnlyHint: true, openWorldHint: false };
  return [
    {
      name: 'search',
      title: 'Search the site',
      description: `Finds the parts of ${site.config.name}’s website that answer a question.`,
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'A question or keywords.' },
          limit: { type: 'integer', minimum: 1, maximum: 10, default: 5 },
        },
        required: ['query'],
      },
      annotations: readOnly,
    },
    {
      name: 'get-page',
      title: 'Read a page',
      description: `A page of ${site.config.name}’s website as Markdown, by its address or path (for example /about).`,
      inputSchema: {
        type: 'object',
        properties: { url: { type: 'string', description: 'The page’s address or path.' } },
        required: ['url'],
      },
      annotations: readOnly,
    },
    {
      name: 'list-pages',
      title: 'List the pages',
      description: 'Every page agents can read, with its title and Markdown address.',
      inputSchema: { type: 'object', properties: {} },
      annotations: readOnly,
    },
  ];
}

async function callTool(id: JsonRpcId, params: Record<string, unknown>, site: Site, note: QueryNote): Promise<Response> {
  const args = isObject(params.arguments) ? params.arguments : {};

  switch (params.name) {
    case 'search': {
      const query = text(args.query, 200);
      if (query === '') {
        return toolError(id, 'Give a query.');
      }
      const results = search(await site.documents(), query, clamp(args.limit, 1, 10, 5));
      note({ source: 'mcp', tool: 'search', text: query, results: results.length });
      return rpcResult(id, {
        content: [{ type: 'text', text: resultsMarkdown(site.config.name, query, results, site.origin) }],
        structuredContent: { results },
      });
    }
    case 'get-page': {
      const asked = text(args.url, 500);
      const page = await site.page(asked);
      note({ source: 'mcp', tool: 'get-page', text: pathOf(asked, site.origin), results: page ? 1 : 0 });
      if (!page) {
        return toolError(id, `No such page. Every page is listed at ${site.origin}/sitemap.md.`);
      }
      return rpcResult(id, { content: [{ type: 'text', text: page.markdown }] });
    }
    case 'list-pages': {
      const pages = (await site.documents()).map(({ title, url, markdownUrl }) => ({ title, url, markdownUrl }));
      note({ source: 'mcp', tool: 'list-pages', text: '', results: pages.length });
      const markdown = pages.map((page) => `- [${page.title}](${page.markdownUrl})`).join('\n');
      return rpcResult(id, { content: [{ type: 'text', text: markdown }], structuredContent: { pages } });
    }
    default:
      return rpcError(id, -32602, 'Unknown tool. Use tools/list.');
  }
}

// ---- A2A ----

export async function handleA2a(request: Request, site: Site, note: QueryNote = () => {}): Promise<Response> {
  const message = await readMessage(request);
  if (!message) {
    return rpcError(null, -32600, 'Invalid request: send one JSON-RPC 2.0 message.', 400);
  }
  const id = safeId(message.id);
  const legacy = message.method === 'message/send';
  if (message.method !== 'SendMessage' && !legacy) {
    return rpcError(id, -32601, 'Method not found: use SendMessage.');
  }

  const params = isObject(message.params) ? message.params : {};
  const parts = isObject(params.message) && Array.isArray(params.message.parts) ? params.message.parts : [];
  const asked = parts
    .map((part) => (isObject(part) && typeof part.text === 'string' ? part.text : ''))
    .join(' ')
    .replace(/<[^>]*>/g, '')
    .trim()
    .slice(0, 500);
  if (asked === '') {
    return rpcError(id, -32602, 'Send a message with a text part: a question, or the address of a page on this site.');
  }

  const isAddress = asked.startsWith(site.origin) && !/\s/.test(asked);
  const page = isAddress ? await site.page(asked) : null;
  let answer: string;
  if (page) {
    answer = page.markdown;
    note({ source: 'a2a', tool: 'get-page', text: pathOf(asked, site.origin), results: 1 });
  } else {
    const results = search(await site.documents(), asked);
    answer = resultsMarkdown(site.config.name, asked, results, site.origin);
    note({ source: 'a2a', tool: 'message', text: asked, results: results.length });
  }

  const reply = {
    messageId: crypto.randomUUID(),
    role: legacy ? 'agent' : 'ROLE_AGENT',
    parts: [legacy ? { kind: 'text', text: answer } : { text: answer, mediaType: 'text/markdown' }],
  };
  return rpcResult(id, legacy ? { kind: 'message', ...reply } : { message: reply });
}

/** A page address as its path on the site ("https://example.com/menu" → "/menu"); other text as it is. */
function pathOf(address: string, origin: string): string {
  return address.startsWith(origin) ? address.slice(origin.length) || '/' : address;
}

// ---- JSON-RPC helpers ----

async function readMessage(request: Request): Promise<JsonRpcMessage | null> {
  try {
    const body = (await request.json()) as unknown;
    if (isObject(body) && body.jsonrpc === '2.0' && typeof body.method === 'string') {
      return body as JsonRpcMessage;
    }
  } catch {
    // Not JSON.
  }
  return null;
}

/** Ids are echoed back, so only plain numbers and short plain strings are kept. */
function safeId(id: unknown): JsonRpcId {
  if (typeof id === 'number' && Number.isFinite(id)) {
    return id;
  }
  if (typeof id === 'string') {
    return id.replace(/<[^>]*>/g, '').slice(0, 100);
  }
  return null;
}

function rpcResult(id: JsonRpcId, result: unknown): Response {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id, result }), { headers: JSON_HEADERS });
}

function rpcError(id: JsonRpcId, code: number, message: string, status = 200): Response {
  return new Response(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }), { status, headers: JSON_HEADERS });
}

function toolError(id: JsonRpcId, message: string): Response {
  return rpcResult(id, { content: [{ type: 'text', text: message }], isError: true });
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === 'number' ? Math.floor(value) : fallback;
  return Math.min(max, Math.max(min, number));
}
