/**
 * Turns one rendered HTML page into Markdown for AI agents:
 *
 *   ---
 *   title: "Opening times"
 *   description: "…"
 *   url: "https://harbourbakery.com/opening-times"
 *   lang: "en"
 *   ---
 *
 *   (the page's own content, as Markdown)
 *
 * Only the page's own content is kept: <main> (or <article>, or the body
 * without its header, navigation and footer). Scripts, styles, forms,
 * buttons, pictures drawn in SVG, decoration marked aria-hidden and anything
 * marked data-agents-skip are left out.
 */
// domino is the HTML parser turndown itself uses, so it adds nothing to an install.
import domino from '@mixmark-io/domino';
import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import type { ResolvedConfig } from './config.js';

/** Elements that mean nothing as text, anywhere in the page. */
const ALWAYS_REMOVED = [
  'script', 'style', 'noscript', 'template', 'svg', 'canvas', 'iframe', 'object', 'embed',
  'form', 'button', 'input', 'select', 'textarea', 'label', 'dialog',
  'nav', 'aside', '[role="navigation"]', '[role="dialog"]',
  '[aria-hidden="true"]', '[data-agents-skip]',
];

/** Site-wide parts, left out only when there's no <main> or <article> to go by. */
const CHROME = ['header', 'footer', '[role="banner"]', '[role="contentinfo"]'];

export interface MarkdownPage {
  title: string;
  description: string;
  /** The whole Markdown, front matter included. */
  markdown: string;
}

export function htmlToMarkdown(html: string, url: string, config: ResolvedConfig): MarkdownPage {
  const document = domino.createDocument(html);

  const title = withoutSiteName((document.querySelector('title')?.textContent ?? '').trim(), config.name);
  const description = (document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '').trim();
  const language = document.documentElement?.getAttribute('lang') || config.language;

  const content = findContent(document, config.markdown.contentSelector);
  const isWholeBody = content?.tagName?.toLowerCase() === 'body';
  const removed = [...ALWAYS_REMOVED, ...(isWholeBody ? CHROME : []), ...config.markdown.remove];

  let body = '';
  if (content) {
    for (const element of [...content.querySelectorAll(removed.join(','))]) {
      element.remove();
    }
    makeAddressesAbsolute(content, url);
    body = converter().turndown(content.innerHTML);
  }

  const front: Record<string, string> = { title, description, url, lang: language };
  const markdown = frontMatter(front) + '\n' + tidy(body) + '\n';

  return { title, description, markdown };
}

/** The element holding the page's own content. */
function findContent(document: Document, selector: string | null): Element | null {
  const candidates = [selector, 'main', '[role="main"]', 'article', 'body'].filter(Boolean) as string[];
  for (const candidate of candidates) {
    const found = document.querySelector(candidate);
    if (found) {
      return found;
    }
  }
  return null;
}

/** Links and images keep working when the Markdown is read somewhere else. */
function makeAddressesAbsolute(content: Element, url: string): void {
  for (const [selector, attribute] of [['a[href]', 'href'], ['img[src]', 'src']] as const) {
    for (const element of [...content.querySelectorAll(selector)]) {
      const value = element.getAttribute(attribute) ?? '';
      if (value.startsWith('#') || value.startsWith('mailto:') || value.startsWith('tel:')) {
        continue;
      }
      try {
        element.setAttribute(attribute, new URL(value, url).href);
      } catch {
        // An address that isn't one: leave it as it is.
      }
    }
  }
}

function converter(): TurndownService {
  const service = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
    emDelimiter: '*',
  });
  service.use(gfm); // Tables stay tables.
  // Images without alt text say nothing to an agent.
  service.addRule('imagesWithoutAlt', {
    filter: (node) => node.nodeName === 'IMG' && !(node as HTMLElement).getAttribute('alt'),
    replacement: () => '',
  });
  return service;
}

/**
 * "Menu – Harbour Bakery" → "Menu": the site's name after a dash, bar or dot
 * is the same on every page. A title that is only the site's name stays.
 */
function withoutSiteName(title: string, siteName: string): string {
  const escaped = siteName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const shorter = title.replace(new RegExp(`\\s*[-–—|·:]\\s*${escaped}$`, 'i'), '').trim();
  return shorter || title;
}

/** No runs of blank lines, no spaces at line ends, one space after list markers. */
function tidy(markdown: string): string {
  let inCode = false;
  return markdown
    .split('\n')
    .map((line) => {
      if (line.trimStart().startsWith('```')) {
        inCode = !inCode;
      }
      // Turndown writes "-   item" and "1.  item"; Markdown needs only one space.
      return inCode ? line : line.replace(/\s+$/, '').replace(/^(\s*)([-*]|\d+\.)\s{2,}(?=\S)/, '$1$2 ');
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function frontMatter(fields: Record<string, string>): string {
  const lines = Object.entries(fields)
    .filter(([, value]) => value !== '')
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`);
  return `---\n${lines.join('\n')}\n---\n`;
}

/** Roughly how many tokens a text is (about four characters each). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
