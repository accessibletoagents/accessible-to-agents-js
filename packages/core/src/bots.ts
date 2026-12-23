/**
 * Known AI crawlers and agents, in three groups, for robots.txt rules and
 * for counting visits. A copy of data/ai-bots.json at the top of this repo,
 * the one list shared with the WordPress plugin and the PHP packages: change
 * the JSON, then this file (a test checks they match).
 *
 *   training  collects content to train AI models
 *   search    indexes content for AI search and answers
 *   user      fetches a page because a person asked it to
 *
 * plus search-engine: Googlebot and Bingbot, which Google's and Microsoft's
 * AI fetch pages through (Gemini's research reads pages as Googlebot).
 * Counted for Insights, never written into robots.txt: blocking them would
 * take a site out of search.
 */
export type BotCategory = 'training' | 'search' | 'user' | 'search-engine';

export interface AiBot {
  /** The name shown in Insights. */
  name: string;
  operator: string;
  /** The User-agent token used in robots.txt. */
  token: string;
  /** Text looked for in the User-Agent header (any case), or null for robots.txt-only tokens that never visit. */
  ua: string | null;
  category: BotCategory;
}

/** In order: more specific User-Agent text comes before shorter text it contains. */
export const AI_BOTS: AiBot[] = [
  // Training
  { name: 'GPTBot', operator: 'OpenAI', token: 'GPTBot', ua: 'GPTBot', category: 'training' },
  { name: 'ClaudeBot', operator: 'Anthropic', token: 'ClaudeBot', ua: 'ClaudeBot', category: 'training' },
  { name: 'anthropic-ai', operator: 'Anthropic', token: 'anthropic-ai', ua: 'anthropic-ai', category: 'training' },
  { name: 'Google-Extended', operator: 'Google', token: 'Google-Extended', ua: null, category: 'training' },
  { name: 'Applebot-Extended', operator: 'Apple', token: 'Applebot-Extended', ua: null, category: 'training' },
  { name: 'CCBot', operator: 'Common Crawl', token: 'CCBot', ua: 'CCBot', category: 'training' },
  { name: 'Meta-ExternalAgent', operator: 'Meta', token: 'meta-externalagent', ua: 'meta-externalagent', category: 'training' },
  { name: 'Bytespider', operator: 'ByteDance', token: 'Bytespider', ua: 'Bytespider', category: 'training' },
  { name: 'Cohere training crawler', operator: 'Cohere', token: 'cohere-training-data-crawler', ua: 'cohere-training-data-crawler', category: 'training' },
  { name: 'AI2Bot', operator: 'Allen Institute for AI', token: 'AI2Bot', ua: 'AI2Bot', category: 'training' },
  { name: 'Diffbot', operator: 'Diffbot', token: 'Diffbot', ua: 'Diffbot', category: 'training' },
  { name: 'Omgilibot', operator: 'Webz.io', token: 'omgilibot', ua: 'omgilibot', category: 'training' },
  { name: 'Timpibot', operator: 'Timpi', token: 'Timpibot', ua: 'Timpibot', category: 'training' },
  { name: 'Reflectionbot', operator: 'Reflection AI', token: 'Reflectionbot', ua: 'Reflectionbot', category: 'training' },
  { name: 'GrokBot', operator: 'xAI', token: 'GrokBot', ua: 'GrokBot', category: 'training' },
  { name: 'xAI-Grok', operator: 'xAI', token: 'xAI-Grok', ua: 'xAI-Grok', category: 'training' },
  { name: 'DeepSeekBot', operator: 'DeepSeek', token: 'DeepSeekBot', ua: 'DeepSeekBot', category: 'training' },
  { name: 'KimiBot', operator: 'Moonshot AI', token: 'KimiBot', ua: 'KimiBot', category: 'training' },
  { name: 'TikTokSpider', operator: 'ByteDance', token: 'TikTokSpider', ua: 'TikTokSpider', category: 'training' },

  // Search indexing
  { name: 'OAI-SearchBot', operator: 'OpenAI', token: 'OAI-SearchBot', ua: 'OAI-SearchBot', category: 'search' },
  { name: 'Claude-SearchBot', operator: 'Anthropic', token: 'Claude-SearchBot', ua: 'Claude-SearchBot', category: 'search' },
  { name: 'PerplexityBot', operator: 'Perplexity', token: 'PerplexityBot', ua: 'PerplexityBot', category: 'search' },
  { name: 'Amazonbot', operator: 'Amazon', token: 'Amazonbot', ua: 'Amazonbot', category: 'search' },
  { name: 'DuckAssistBot', operator: 'DuckDuckGo', token: 'DuckAssistBot', ua: 'DuckAssistBot', category: 'search' },
  { name: 'Applebot', operator: 'Apple', token: 'Applebot', ua: 'Applebot', category: 'search' },
  { name: 'Meta-WebIndexer', operator: 'Meta', token: 'meta-webindexer', ua: 'meta-webindexer', category: 'search' },
  { name: 'ExaSearchBot', operator: 'Exa', token: 'ExaSearchBot', ua: 'ExaSearchBot', category: 'search' },
  { name: 'SofyaBot', operator: 'Sofya', token: 'SofyaBot', ua: 'SofyaBot', category: 'search' },
  { name: 'KeenableBot', operator: 'Keenable', token: 'KeenableBot', ua: 'KeenableBot', category: 'search' },
  { name: 'ShapBot', operator: 'Parallel', token: 'ShapBot', ua: 'ShapBot', category: 'search' },
  { name: 'Kimi-SearchBot', operator: 'Moonshot AI', token: 'Kimi-SearchBot', ua: 'Kimi-SearchBot', category: 'search' },
  { name: 'Amzn-SearchBot', operator: 'Amazon', token: 'Amzn-SearchBot', ua: 'Amzn-SearchBot', category: 'search' },
  { name: 'Bravebot', operator: 'Brave', token: 'Bravebot', ua: 'Bravebot', category: 'search' },
  { name: 'YouBot', operator: 'You.com', token: 'YouBot', ua: 'YouBot', category: 'search' },

  // Fetching for a person
  { name: 'ChatGPT-User', operator: 'OpenAI', token: 'ChatGPT-User', ua: 'ChatGPT-User', category: 'user' },
  { name: 'Claude-User', operator: 'Anthropic', token: 'Claude-User', ua: 'Claude-User', category: 'user' },
  { name: 'Perplexity-User', operator: 'Perplexity', token: 'Perplexity-User', ua: 'Perplexity-User', category: 'user' },
  { name: 'Meta-ExternalFetcher', operator: 'Meta', token: 'meta-externalfetcher', ua: 'meta-externalfetcher', category: 'user' },
  { name: 'MistralAI-User', operator: 'Mistral', token: 'MistralAI-User', ua: 'MistralAI-User', category: 'user' },
  { name: 'ExaUser', operator: 'Exa', token: 'ExaUser', ua: 'ExaUser', category: 'user' },
  { name: 'Sofya-User', operator: 'Sofya', token: 'Sofya-User', ua: 'Sofya-User', category: 'user' },
  { name: 'Keenable-User', operator: 'Keenable', token: 'Keenable-User', ua: 'Keenable-User', category: 'user' },
  { name: 'Kimi-User', operator: 'Moonshot AI', token: 'Kimi-User', ua: 'Kimi-User', category: 'user' },
  { name: 'Amzn-User', operator: 'Amazon', token: 'Amzn-User', ua: 'Amzn-User', category: 'user' },
  { name: 'Manus-User', operator: 'Manus', token: 'Manus-User', ua: 'Manus-User', category: 'user' },
  { name: 'Google-Agent', operator: 'Google', token: 'Google-Agent', ua: 'Google-Agent', category: 'user' },
  { name: 'Gemini Notebook', operator: 'Google', token: 'Google-GeminiNotebook', ua: 'Google-GeminiNotebook', category: 'user' },
  { name: 'NotebookLM', operator: 'Google', token: 'Google-NotebookLM', ua: 'Google-NotebookLM', category: 'user' },
  { name: 'GoogleAgent-URLContext', operator: 'Google', token: 'GoogleAgent-URLContext', ua: 'GoogleAgent-URLContext', category: 'user' },
  { name: 'Gemini-Deep-Research', operator: 'Google', token: 'Gemini-Deep-Research', ua: 'Gemini-Deep-Research', category: 'user' },

  // Search engines: counted for Insights, never written into robots.txt
  { name: 'Googlebot', operator: 'Google', token: 'Googlebot', ua: 'Googlebot', category: 'search-engine' },
  { name: 'Bingbot', operator: 'Microsoft', token: 'bingbot', ua: 'bingbot', category: 'search-engine' },
];

/** The known AI bot a User-Agent header belongs to, or null. */
export function detectBot(userAgent: string): AiBot | null {
  const ua = userAgent.toLowerCase();
  if (ua === '') {
    return null;
  }
  return AI_BOTS.find((bot) => bot.ua !== null && ua.includes(bot.ua.toLowerCase())) ?? null;
}
