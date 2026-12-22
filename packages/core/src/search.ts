/**
 * Search over the site's pages, for agents: /.well-known/search, the MCP
 * server's search tool and the A2A agent all use it.
 *
 * It searches each page's Markdown section by section, so a question about
 * one part of a long page finds that part. Simple word counting, with plural
 * and singular forms matching each other: fine for the hundred or so pages
 * a site gives agents.
 */
import type { SiteDocument } from './site.js';

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'can', 'do', 'does', 'for', 'how', 'i', 'in', 'is', 'it', 'me', 'my',
  'of', 'on', 'or', 'the', 'to', 'what', 'when', 'where', 'which', 'with', 'you', 'your',
]);

export interface SearchResult {
  /** The section's heading. */
  title: string;
  /** The page's title. */
  page: string;
  url: string;
  markdownUrl: string;
  /** About 280 characters around the first match. */
  extract: string;
}

export function search(documents: SiteDocument[], query: string, limit = 5): SearchResult[] {
  const terms = searchTerms(query);
  if (terms.length === 0) {
    return [];
  }

  const matches: Array<SearchResult & { score: number }> = [];
  for (const document of documents) {
    for (const [heading, text] of sections(document)) {
      const lowerText = text.toLowerCase();
      const lowerHeading = `${heading} ${document.title}`.toLowerCase();
      let score = 0;
      for (const forms of terms) {
        // Each form of a word counts; a match in the heading counts five times.
        for (const form of forms) {
          score += count(lowerText, form) + 5 * count(lowerHeading, form);
        }
      }
      if (score > 0) {
        matches.push({
          score,
          title: heading,
          page: document.title,
          url: document.url,
          markdownUrl: document.markdownUrl,
          extract: extract(text, terms.flat()),
        });
      }
    }
  }
  matches.sort((a, b) => b.score - a.score);

  // At most two sections from any one page.
  const results: SearchResult[] = [];
  const perPage = new Map<string, number>();
  for (const { score: _score, ...result } of matches) {
    const shown = (perPage.get(result.url) ?? 0) + 1;
    perPage.set(result.url, shown);
    if (shown <= 2) {
      results.push(result);
    }
    if (results.length >= limit) {
      break;
    }
  }
  return results;
}

/** Results as Markdown, for agents. */
export function resultsMarkdown(siteName: string, query: string, results: SearchResult[], origin: string): string {
  let out = `# Search results for “${query}” on ${siteName}\n\n`;
  if (results.length === 0) {
    return `${out}Nothing matched. Every page is listed at ${origin}/sitemap.md, and the whole site is in ${origin}/llms-full.txt.\n`;
  }
  results.forEach((result, index) => {
    out += `${index + 1}. **[${result.title}](${result.url})** (${result.page}, Markdown: ${result.markdownUrl})\n`;
    out += `   ${result.extract}\n\n`;
  });
  return out;
}

/** Each word of the query, with its singular and plural forms. */
export function searchTerms(query: string): string[][] {
  const words = query.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}.\-']*/gu) ?? [];
  const unique = [...new Set(words.filter((word) => word.length > 1 && !STOP_WORDS.has(word)))];
  return unique.map((word) => [...new Set([word, ...otherForms(word)])]);
}

/** "boxes" ↔ "box", "cakes" ↔ "cake", "berries" ↔ "berry". English only, and simple on purpose. */
function otherForms(word: string): string[] {
  if (word.length < 4) {
    return [];
  }
  if (word.endsWith('ies')) {
    return [word.slice(0, -3) + 'y'];
  }
  if (/(s|x|z|ch|sh)es$/.test(word)) {
    return [word.slice(0, -2)];
  }
  if (word.endsWith('s') && !word.endsWith('ss')) {
    return [word.slice(0, -1)];
  }
  if (word.endsWith('y') && !/[aeiou]y$/.test(word)) {
    return [word.slice(0, -1) + 'ies'];
  }
  if (/(s|x|z|ch|sh)$/.test(word)) {
    return [word + 'es'];
  }
  return [word + 's'];
}

/** Each heading (#, ## or ###) and the text under it. The front matter is left out. */
function sections(document: SiteDocument): Array<[string, string]> {
  const body = document.markdown.replace(/^---\n[\s\S]*?\n---\n/, '');
  const found: Array<[string, string]> = [];
  for (const chunk of body.split(/^(?=#{1,3} )/m)) {
    const heading = chunk.match(/^#{1,3} (.+)$/m);
    if (heading) {
      found.push([heading[1].trim(), chunk]);
    } else if (chunk.trim() !== '') {
      found.push([document.title, chunk]); // Text before the first heading.
    }
  }
  return found;
}

function count(haystack: string, needle: string): number {
  // Whole words only: "art" doesn't match "start".
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(needle)}(?![\\p{L}\\p{N}])`, 'gu');
  return haystack.match(pattern)?.length ?? 0;
}

function extract(text: string, forms: string[]): string {
  const plain = text.replace(/^#{1,3} .+$/m, '').replace(/\s+/g, ' ').trim();
  const lower = plain.toLowerCase();
  let at = 0;
  for (const form of forms) {
    const found = lower.indexOf(form);
    if (found !== -1) {
      at = Math.max(0, found - 80);
      break;
    }
  }
  const piece = plain.slice(at, at + 280);
  return (at > 0 ? '…' : '') + piece + (at + 280 < plain.length ? '…' : '');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
