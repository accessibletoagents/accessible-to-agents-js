/**
 * @accessibletoagents/core: make any website easy and safe for AI agents to
 * read. Framework-agnostic: it works with web-standard Request and Response.
 * Framework packages (like @accessibletoagents/next) wrap createAgents().
 */
export { createAgents, type Agents, type AgentRoute } from './handler.js';
export { defineConfig, resolveConfig, type AgentsConfig, type ResolvedConfig, type PageEntry, type CrawlerRule } from './config.js';
export { AI_BOTS, detectBot, type AiBot, type BotCategory } from './bots.js';
export { AI_REFERRERS, detectReferrer, type AiReferrer } from './referrers.js';
export { INSIGHTS_ENDPOINT, maskQuery, type Visit, type VisitCategory, type VisitFormat, type VisitQuery, type VisitResponse } from './visits.js';
export { htmlToMarkdown, estimateTokens, type MarkdownPage } from './markdown.js';
export { createRouter, INTERNAL_HEADER, type Router } from './router.js';
export { Site, clearCache, type SiteDocument } from './site.js';
export { search, resultsMarkdown, type SearchResult } from './search.js';
export { robotsTxt, llmsTxt, contentSignal } from './discovery.js';
export { siteOrigin, siteUrlMissing } from './origin.js';
