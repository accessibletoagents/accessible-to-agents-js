/**
 * The one configuration object. Every feature has its own switch, and
 * everything has a sensible default, so the smallest config is just the
 * site's name:
 *
 *   defineConfig({ name: 'Harbour Bakery' })
 *
 * resolveConfig() fills in the defaults; the rest of the package reads only
 * the resolved config.
 */

import { INSIGHTS_ENDPOINT, type Visit } from './visits.js';

/** Allow or block a group of AI crawlers in robots.txt. */
export type CrawlerRule = 'allow' | 'block';

/** One page you list yourself, instead of reading the site's sitemap.xml. */
export interface PageEntry {
  /** The page's path, e.g. "/menu". */
  path: string;
  /** Shown in llms.txt; when left out, the page's own <title> is used. */
  title?: string;
  /** Shown in llms.txt; when left out, the page's meta description is used. */
  description?: string;
}

export interface AgentsConfig {
  /** The site's name, as agents should see it. */
  name: string;
  /** One or two sentences on what the site is. Top of llms.txt and the agent cards. */
  description?: string;
  /**
   * The site's public address, e.g. "https://harbourbakery.com". When left
   * out, the address each request arrived on is used. A site in a folder
   * gives the folder too ("https://example.com/shop"): every address agents
   * get is then inside it (/shop/llms.txt, /shop/menu.md).
   */
  siteUrl?: string;
  /** Who runs the site (agent card, RSL licence). Defaults to `name`. */
  organization?: string;
  /** The language of the site's pages, for Markdown front matter. */
  language?: string;

  /**
   * Which pages agents get. Defaults to every page in /sitemap.xml (and the
   * sitemaps it lists). Give a list, or a function that returns one, to
   * choose them yourself.
   */
  pages?: PageEntry[] | (() => PageEntry[] | Promise<PageEntry[]>);
  /** Paths agents never get, as prefixes. Default: ["/api", "/admin"]. */
  exclude?: string[];
  /** At most this many pages are read for llms.txt, llms-full.txt and search. Default 100. */
  maxPages?: number;

  markdown?: {
    /** Serve Markdown versions: /page.md, ?format=md and Accept: text/markdown. Default true. */
    enabled?: boolean;
    /**
     * The CSS selector for each page's own content. Default: <main>, else
     * <article>, else <body> without its header, navigation and footer.
     */
    contentSelector?: string;
    /** CSS selectors to leave out of the Markdown, e.g. ".newsletter-signup". */
    remove?: string[];
  };

  /** /llms.txt and /llms-full.txt. Default true. */
  llmsTxt?: boolean;
  /** /sitemap.md, a Markdown list of every page. Default true. */
  sitemapMd?: boolean;

  /** robots.txt with AI crawler rules. Set to false if your site makes its own robots.txt. */
  robots?:
    | false
    | {
        /** Crawlers that collect content to train AI models (GPTBot, ClaudeBot, CCBot…). Default "allow". */
        training?: CrawlerRule;
        /** Crawlers that index content for AI search and answers (OAI-SearchBot, PerplexityBot…). Default "allow". */
        search?: CrawlerRule;
        /** Agents fetching a page because a person asked them to (ChatGPT-User, Claude-User…). Default "allow". */
        user?: CrawlerRule;
        /** More lines to add, e.g. ["Disallow: /drafts/"] for every crawler. */
        extra?: string[];
      };

  /**
   * Content signals (contentsignals.org): what you allow your content to be
   * used for. Added to robots.txt and as a Content-Signal header.
   * Set to false to leave them out.
   */
  contentSignals?:
    | false
    | {
        search?: boolean;
        aiInput?: boolean;
        aiTrain?: boolean;
      };

  /** An RSL licence at /license.xml. Set to false to leave it out. */
  licence?:
    | false
    | {
        /** What machines may do with your content. Default: all. */
        permits?: Array<'ai-all' | 'ai-train' | 'ai-input' | 'ai-index' | 'search'>;
        /** "attribution" (credit the site) or "free". Default "attribution". */
        payment?: 'attribution' | 'free';
      };

  /** Agent search at /.well-known/search?q=… Default true. */
  search?: boolean;
  /** A read-only MCP server at /mcp. Default true. */
  mcp?: boolean;
  /** A read-only A2A agent at /a2a, described at /.well-known/agent-card.json. Default true. */
  a2a?: boolean;
  /** /.well-known/api-catalog (RFC 9727). Default true. */
  apiCatalog?: boolean;
  /** An Agent Skill at /.well-known/agent-skills/. Default true. */
  agentSkill?: boolean;

  /** How long built Markdown, llms.txt and search data are kept, in seconds. Default 300. */
  cacheSeconds?: number;

  /**
   * Counting AI agents' visits. Off until you give `onVisit` or `key`.
   * People's ordinary visits are never counted, and no IP address or full
   * User-Agent is part of a visit.
   */
  insights?: {
    /** Called for each visit by an AI agent (and each person sent by an AI assistant), after the response. */
    onVisit?: (visit: Visit, request: Request) => void | Promise<void>;
    /**
     * Your Accessible to Agents Insights key (a paid service, with a free
     * plan): visits are sent there and shown at accessibletoagents.com.
     * Keep it in an environment variable, e.g. process.env.ATA_INSIGHTS_KEY.
     */
    key?: string;
    /** Count people who arrive from an AI assistant (ChatGPT, Perplexity…). Default true. */
    referrals?: boolean;
    /** Where visits are sent. Leave as it is. */
    endpoint?: string;
  };
}

/** The config with every default filled in. */
export interface ResolvedConfig {
  name: string;
  description: string;
  siteUrl: string | null;
  /** The folder the site is in, from siteUrl ("/shop"), or "" at the root. */
  basePath: string;
  organization: string;
  language: string;
  pages: AgentsConfig['pages'] | null;
  exclude: string[];
  maxPages: number;
  markdown: { enabled: boolean; contentSelector: string | null; remove: string[] };
  llmsTxt: boolean;
  sitemapMd: boolean;
  robots: false | { training: CrawlerRule; search: CrawlerRule; user: CrawlerRule; extra: string[] };
  contentSignals: false | { search: boolean; aiInput: boolean; aiTrain: boolean };
  licence: false | { permits: string[]; payment: 'attribution' | 'free' };
  search: boolean;
  mcp: boolean;
  a2a: boolean;
  apiCatalog: boolean;
  agentSkill: boolean;
  cacheSeconds: number;
  insights: {
    /** True when there's somewhere for visits to go (onVisit or key). */
    enabled: boolean;
    onVisit: ((visit: Visit, request: Request) => void | Promise<void>) | null;
    key: string | null;
    referrals: boolean;
    endpoint: string;
  };
}

/** Type help for config files: `export default defineConfig({ … })`. */
export function defineConfig(config: AgentsConfig): AgentsConfig {
  return config;
}

export function resolveConfig(config: AgentsConfig): ResolvedConfig {
  if (!config || typeof config.name !== 'string' || config.name.trim() === '') {
    throw new Error('Accessible to Agents: the config needs a `name` (your site’s name).');
  }

  return {
    name: config.name.trim(),
    description: config.description?.trim() ?? '',
    siteUrl: config.siteUrl ? config.siteUrl.replace(/\/+$/, '') : null,
    basePath: config.siteUrl ? new URL(config.siteUrl).pathname.replace(/\/+$/, '') : '',
    organization: config.organization ?? config.name,
    language: config.language ?? 'en',
    pages: config.pages ?? null,
    exclude: config.exclude ?? ['/api', '/admin'],
    maxPages: config.maxPages ?? 100,
    markdown: {
      enabled: config.markdown?.enabled ?? true,
      contentSelector: config.markdown?.contentSelector ?? null,
      remove: config.markdown?.remove ?? [],
    },
    llmsTxt: config.llmsTxt ?? true,
    sitemapMd: config.sitemapMd ?? true,
    robots:
      config.robots === false
        ? false
        : {
            training: config.robots?.training ?? 'allow',
            search: config.robots?.search ?? 'allow',
            user: config.robots?.user ?? 'allow',
            extra: config.robots?.extra ?? [],
          },
    contentSignals:
      config.contentSignals === false
        ? false
        : {
            search: config.contentSignals?.search ?? true,
            aiInput: config.contentSignals?.aiInput ?? true,
            aiTrain: config.contentSignals?.aiTrain ?? true,
          },
    licence:
      config.licence === false
        ? false
        : {
            permits: config.licence?.permits ?? ['ai-all'],
            payment: config.licence?.payment ?? 'attribution',
          },
    search: config.search ?? true,
    mcp: config.mcp ?? true,
    a2a: config.a2a ?? true,
    apiCatalog: config.apiCatalog ?? true,
    agentSkill: config.agentSkill ?? true,
    cacheSeconds: config.cacheSeconds ?? 300,
    insights: {
      enabled: Boolean(config.insights?.onVisit || config.insights?.key),
      onVisit: config.insights?.onVisit ?? null,
      key: config.insights?.key?.trim() || null,
      referrals: config.insights?.referrals ?? true,
      endpoint: config.insights?.endpoint ?? INSIGHTS_ENDPOINT,
    },
  };
}
