/**
 * The files agents look for, each built from the config and the site's
 * pages: llms.txt, llms-full.txt, sitemap.md, robots.txt, the RSL licence,
 * the API catalog, the MCP server card and AI catalog, the A2A agent card,
 * and an Agent Skill.
 */
import { AI_BOTS, type BotCategory } from './bots.js';
import type { ResolvedConfig } from './config.js';
import type { SiteDocument } from './site.js';

export const MCP_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
export const A2A_PROTOCOL_VERSION = '1.0';

/** A short, safe name for ids: "Harbour Bakery" → "harbour-bakery". */
export function slug(text: string): string {
  return text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'site';
}

/** /llms.txt: the site in a few lines, then a link to each page's Markdown. */
export function llmsTxt(config: ResolvedConfig, origin: string, documents: SiteDocument[]): string {
  let out = `# ${config.name}\n\n`;
  if (config.description) {
    out += `> ${config.description}\n\n`;
  }
  out += 'Every page here is also available as Markdown: add .md to its address, or ask for it with the header Accept: text/markdown.';
  if (config.search) {
    out += ` Search the site: ${origin}/.well-known/search?q=your+question`;
  }
  out += '\n\n## Pages\n\n';
  for (const document of documents) {
    out += `- [${document.title || document.path}](${document.markdownUrl})${document.description ? `: ${document.description}` : ''}\n`;
  }
  const extras = [
    config.sitemapMd ? `- [Every page, as a list](${origin}/sitemap.md)` : '',
    `- [The whole site in one file](${origin}/llms-full.txt)`,
    config.mcp ? `- [MCP server (read-only)](${origin}/mcp)` : '',
  ].filter(Boolean);
  out += `\n## Optional\n\n${extras.join('\n')}\n`;
  return out;
}

/** /llms-full.txt: every page's Markdown, one after another. */
export function llmsFullTxt(config: ResolvedConfig, documents: SiteDocument[]): string {
  const parts = documents.map((document) => document.markdown.trim());
  return `# ${config.name}\n\n${config.description ? `> ${config.description}\n\n` : ''}${parts.join('\n\n---\n\n')}\n`;
}

/** /sitemap.md: every page, as a Markdown list. */
export function sitemapMarkdown(config: ResolvedConfig, documents: SiteDocument[]): string {
  const lines = documents.map((document) => `- [${document.title || document.path}](${document.markdownUrl})`);
  return `# ${config.name}: every page\n\n${lines.join('\n')}\n`;
}

/** The Content-Signal value, e.g. "search=yes, ai-input=yes, ai-train=no", or null. */
export function contentSignal(config: ResolvedConfig): string | null {
  if (!config.contentSignals) {
    return null;
  }
  const yesNo = (allowed: boolean) => (allowed ? 'yes' : 'no');
  const { search, aiInput, aiTrain } = config.contentSignals;
  return `search=${yesNo(search)}, ai-input=${yesNo(aiInput)}, ai-train=${yesNo(aiTrain)}`;
}

/** robots.txt: everyone allowed (but excluded paths), then each AI crawler's rule. */
export function robotsTxt(config: ResolvedConfig, origin: string): string {
  if (!config.robots) {
    return '';
  }
  const robots = config.robots;
  const disallowed = config.exclude.map((path) => `Disallow: ${path}`);
  const signal = contentSignal(config);

  let out = 'User-agent: *\n';
  out += disallowed.length ? disallowed.join('\n') + '\n' : 'Allow: /\n';
  if (robots.extra.length) {
    out += robots.extra.join('\n') + '\n';
  }
  if (signal) {
    out += `Content-Signal: ${signal}\n`;
  }

  // Search engines (Googlebot, Bingbot) are never written here: blocking them would take the site out of search.
  const groups: Array<[Exclude<BotCategory, 'search-engine'>, string]> = [
    ['training', 'AI crawlers that collect content to train models'],
    ['search', 'AI search crawlers'],
    ['user', 'AI agents fetching a page for a person'],
  ];
  for (const [category, heading] of groups) {
    const rule = robots[category];
    out += `\n# ${heading}: ${rule === 'allow' ? 'allowed' : 'blocked'}\n`;
    for (const bot of AI_BOTS.filter((candidate) => candidate.category === category)) {
      out += `User-agent: ${bot.token}\n`;
    }
    out += rule === 'allow' ? (disallowed.length ? disallowed.join('\n') + '\n' : 'Allow: /\n') : 'Disallow: /\n';
  }

  out += `\nSitemap: ${origin}/sitemap.xml\n`;
  return out;
}

/** /license.xml: RSL terms for the site's content. */
export function licenceXml(config: ResolvedConfig): string {
  if (!config.licence) {
    return '';
  }
  const escape = (text: string) =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<rsl xmlns="https://rslstandard.org/rsl">\n' +
    '\t<content url="/">\n\t\t<license>\n' +
    `\t\t\t<permits type="usage">${config.licence.permits.join(' ')}</permits>\n` +
    `\t\t\t<payment type="${config.licence.payment}"/>\n` +
    `\t\t</license>\n\t\t<copyright>${escape(config.organization)}</copyright>\n\t</content>\n</rsl>\n`
  );
}

/** /.well-known/api-catalog (RFC 9727): the ways agents can use the site. */
export function apiCatalog(config: ResolvedConfig, origin: string): object {
  const linkset: object[] = [];
  if (config.search) {
    linkset.push({ anchor: `${origin}/.well-known/search`, 'service-doc': [{ href: `${origin}/llms.txt`, type: 'text/plain' }] });
  }
  if (config.mcp) {
    linkset.push({ anchor: `${origin}/mcp`, 'service-desc': [{ href: `${origin}/mcp/server-card`, type: 'application/mcp-server-card+json' }] });
  }
  if (config.a2a) {
    linkset.push({ anchor: `${origin}/a2a`, 'service-desc': [{ href: `${origin}/.well-known/agent-card.json`, type: 'application/a2a-agent-card+json' }] });
  }
  return { linkset };
}

/** /mcp/server-card: the MCP server's description. */
export function mcpServerCard(config: ResolvedConfig, origin: string): object {
  return {
    $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
    name: `${reverseDomain(origin)}/site`,
    version: '1.0.0',
    title: config.name,
    description: `Read-only access to ${config.name}: search the site and read its pages as Markdown.`,
    websiteUrl: origin,
    remotes: [{ type: 'streamable-http', url: `${origin}/mcp`, supportedProtocolVersions: MCP_PROTOCOL_VERSIONS }],
  };
}

/** /.well-known/ai-catalog.json: where to find the MCP server card. */
export function aiCatalog(origin: string): object {
  const host = new URL(origin).hostname;
  return {
    specVersion: '1.0',
    entries: [{ identifier: `urn:air:${host}:mcp:site`, type: 'application/mcp-server-card+json', url: `${origin}/mcp/server-card` }],
  };
}

/** /.well-known/agent-card.json: the A2A agent. */
export function agentCard(config: ResolvedConfig, origin: string): object {
  return {
    name: `${config.name} agent`,
    description: `Answers questions about ${config.name} from its website: send a question to search the site, or one of its page addresses to read that page as Markdown. Read-only.`,
    supportedInterfaces: [{ url: `${origin}/a2a`, protocolBinding: 'JSONRPC', protocolVersion: A2A_PROTOCOL_VERSION }],
    provider: { organization: config.organization, url: origin },
    version: '1.0.0',
    documentationUrl: `${origin}/llms.txt`,
    capabilities: { streaming: false, pushNotifications: false, extendedAgentCard: false },
    defaultInputModes: ['text/plain'],
    defaultOutputModes: ['text/markdown'],
    skills: [
      { id: 'search', name: 'Search the site', description: 'Finds the parts of the site that answer a question, with an extract and a link to each page’s Markdown.', tags: ['search', 'website'] },
      { id: 'read-page', name: 'Read a page', description: 'Send the address of a page on this site to get it as Markdown.', tags: ['read', 'markdown'], examples: [origin] },
    ],
  };
}

/** The Agent Skill's SKILL.md. */
export function skillMarkdown(config: ResolvedConfig, origin: string): string {
  const name = slug(new URL(origin).hostname);
  const lines = [
    '---',
    `name: ${name}`,
    `description: ${JSON.stringify(skillDescription(config))}`,
    '---',
    '',
    `# ${config.name}`,
    '',
    config.description ? `${config.description} ${origin}` : origin,
    '',
    '## Find information',
    '',
    config.search ? `- Search the site: \`GET ${origin}/.well-known/search?q=your+question\` returns the sections that answer it, with links to their Markdown. Search before reading pages one by one.` : '',
    config.llmsTxt ? `- Overview of the site and its pages: ${origin}/llms.txt` : '',
    config.sitemapMd ? `- Every page, as a list: ${origin}/sitemap.md` : '',
    config.mcp ? `- MCP server (read-only, Streamable HTTP): ${origin}/mcp` : '',
    config.a2a ? `- A2A agent: ${origin}/.well-known/agent-card.json` : '',
    '',
    '## Read a page',
    '',
    'Add `.md` to its address (/about → /about.md), or send the header `Accept: text/markdown`.',
    '',
  ];
  return lines.filter((line, index) => line !== '' || lines[index - 1] !== '').join('\n');
}

/** /.well-known/agent-skills/index.json (Agent Skills discovery 0.2). */
export async function skillsIndex(config: ResolvedConfig, origin: string): Promise<object> {
  const name = slug(new URL(origin).hostname);
  const markdown = skillMarkdown(config, origin);
  return {
    $schema: 'https://schemas.agentskills.io/discovery/0.2.0/schema.json',
    skills: [
      {
        name,
        type: 'skill-md',
        description: skillDescription(config),
        url: `${origin}/.well-known/agent-skills/${name}/SKILL.md`,
        digest: `sha256:${await sha256(markdown)}`,
      },
    ],
  };
}

function skillDescription(config: ResolvedConfig): string {
  return `How to find and read information on ${config.name}’s website.`;
}

/** "https://shop.example.com" → "com.example.shop", for MCP server names. */
function reverseDomain(origin: string): string {
  return new URL(origin).hostname.split('.').reverse().join('.');
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
