/**
 * Known AI crawlers and agents, in three groups, for robots.txt rules.
 * The same list as the WordPress plugin's data/ai-bots.php: update both
 * when a new one appears.
 *
 *   training  collects content to train AI models
 *   search    indexes content for AI search and answers
 *   user      fetches a page because a person asked it to
 */
export type BotCategory = 'training' | 'search' | 'user';

export interface AiBot {
  /** The User-agent token used in robots.txt. */
  token: string;
  operator: string;
  category: BotCategory;
}

export const AI_BOTS: AiBot[] = [
  // Training
  { token: 'GPTBot', operator: 'OpenAI', category: 'training' },
  { token: 'ClaudeBot', operator: 'Anthropic', category: 'training' },
  { token: 'anthropic-ai', operator: 'Anthropic', category: 'training' },
  { token: 'Google-Extended', operator: 'Google', category: 'training' },
  { token: 'Applebot-Extended', operator: 'Apple', category: 'training' },
  { token: 'CCBot', operator: 'Common Crawl', category: 'training' },
  { token: 'meta-externalagent', operator: 'Meta', category: 'training' },
  { token: 'Bytespider', operator: 'ByteDance', category: 'training' },
  { token: 'cohere-training-data-crawler', operator: 'Cohere', category: 'training' },
  { token: 'AI2Bot', operator: 'Allen Institute for AI', category: 'training' },
  { token: 'Diffbot', operator: 'Diffbot', category: 'training' },
  { token: 'omgilibot', operator: 'Webz.io', category: 'training' },
  { token: 'Timpibot', operator: 'Timpi', category: 'training' },

  // Search indexing
  { token: 'OAI-SearchBot', operator: 'OpenAI', category: 'search' },
  { token: 'Claude-SearchBot', operator: 'Anthropic', category: 'search' },
  { token: 'PerplexityBot', operator: 'Perplexity', category: 'search' },
  { token: 'Amazonbot', operator: 'Amazon', category: 'search' },
  { token: 'DuckAssistBot', operator: 'DuckDuckGo', category: 'search' },
  { token: 'Applebot', operator: 'Apple', category: 'search' },

  // Fetching for a person
  { token: 'ChatGPT-User', operator: 'OpenAI', category: 'user' },
  { token: 'Claude-User', operator: 'Anthropic', category: 'user' },
  { token: 'Perplexity-User', operator: 'Perplexity', category: 'user' },
  { token: 'meta-externalfetcher', operator: 'Meta', category: 'user' },
  { token: 'MistralAI-User', operator: 'Mistral', category: 'user' },
  { token: 'Google-Agent', operator: 'Google', category: 'user' }, // Google's agents that browse and act for a user (Gemini's agent among them).
  { token: 'Google-GeminiNotebook', operator: 'Google', category: 'user' }, // Gemini Notebook sources (formerly NotebookLM).
  { token: 'Google-NotebookLM', operator: 'Google', category: 'user' },
];
