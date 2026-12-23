/**
 * AI assistants that send people to sites, for counting those visits. A copy
 * of data/ai-referrers.json at the top of this repo (shared with the
 * WordPress plugin and the PHP packages; a test checks they match).
 */
export interface AiReferrer {
  name: string;
  /** Referrer hostnames; subdomains match too. */
  hosts: string[];
  /** utm_source values the assistant adds to links. */
  utm: string[];
}

export const AI_REFERRERS: AiReferrer[] = [
  { name: 'ChatGPT', hosts: ['chatgpt.com', 'chat.openai.com'], utm: ['chatgpt.com', 'chatgpt'] },
  { name: 'Perplexity', hosts: ['perplexity.ai'], utm: ['perplexity', 'perplexity.ai'] },
  { name: 'Claude', hosts: ['claude.ai'], utm: ['claude.ai', 'claude'] },
  { name: 'Gemini', hosts: ['gemini.google.com', 'bard.google.com'], utm: ['gemini'] },
  { name: 'Copilot', hosts: ['copilot.microsoft.com', 'copilot.cloud.microsoft'], utm: ['copilot', 'copilot.com'] },
  { name: 'Meta AI', hosts: ['meta.ai'], utm: ['meta.ai'] },
  { name: 'DeepSeek', hosts: ['chat.deepseek.com'], utm: ['deepseek'] },
  { name: 'Grok', hosts: ['grok.com'], utm: ['grok', 'grok.com'] },
  { name: 'Mistral', hosts: ['chat.mistral.ai'], utm: ['mistral', 'chat.mistral.ai'] },
  { name: 'You.com', hosts: ['you.com'], utm: ['you.com'] },
];

/** The AI assistant that sent this visitor (from the Referer header or utm_source), or null. */
export function detectReferrer(referer: string, utmSource = ''): string | null {
  let host = '';
  try {
    host = referer ? new URL(referer).hostname.toLowerCase() : '';
  } catch {
    host = '';
  }
  const utm = utmSource.toLowerCase();
  for (const source of AI_REFERRERS) {
    if (host !== '' && source.hosts.some((known) => host === known || host.endsWith('.' + known))) {
      return source.name;
    }
    if (utm !== '' && source.utm.includes(utm)) {
      return source.name;
    }
  }
  return null;
}
