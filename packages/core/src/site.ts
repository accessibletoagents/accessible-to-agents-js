/**
 * The site's pages, as agents get them.
 *
 * A page's Markdown is made from the page itself: the site fetches its own
 * page (as a visitor would see it) and converts it. That works whatever the
 * site's content comes from (files, a CMS, a database). The fetch carries
 * INTERNAL_HEADER, so the framework layer passes it straight through instead
 * of answering it with Markdown again.
 *
 * Which pages exist comes from the config's `pages`, or else from the
 * site's own /sitemap.xml. Everything built is kept for `cacheSeconds`.
 */
import type { PageEntry, ResolvedConfig } from './config.js';
import { htmlToMarkdown } from './markdown.js';
import { INTERNAL_HEADER, localPath } from './router.js';

/** Pages fetched at the same time when reading many. */
const CONCURRENCY = 4;

export interface SiteDocument {
  path: string;
  url: string;
  markdownUrl: string;
  title: string;
  description: string;
  markdown: string;
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

// Built pages and lists, shared by every request this server handles.
const cache = new Map<string, { expires: number; value: Promise<unknown> }>();

/** Forgets everything built. For tests, and after a deploy if you keep a long cacheSeconds. */
export function clearCache(): void {
  cache.clear();
}

export class Site {
  readonly origin: string;

  constructor(
    readonly config: ResolvedConfig,
    requestOrigin: string,
    private readonly fetcher: Fetcher = fetch,
  ) {
    this.origin = config.siteUrl ?? requestOrigin.replace(/\/+$/, '');
  }

  url(path: string): string {
    return this.origin + path;
  }

  /** "/menu" → ".../menu.md"; the homepage is "/index.md". */
  markdownUrl(path: string): string {
    return this.origin + (path === '/' ? '/index.md' : path.replace(/\/+$/, '') + '.md');
  }

  /**
   * A path agents may have, tidied ("/menu/" → "/menu"), or null.
   * Excluded paths, files (anything with an extension but .html) and
   * addresses on other sites are refused.
   */
  pagePath(address: string): string | null {
    let path: string;
    try {
      if (/^[a-z][a-z0-9+.-]*:/i.test(address)) {
        // A full address: on this site, and inside its folder if it has one.
        const url = new URL(address);
        const inFolder = localPath(url.pathname, this.config.basePath);
        if (url.origin !== new URL(this.origin).origin || (this.config.basePath !== '' && inFolder === url.pathname)) {
          return null;
        }
        path = decodeURIComponent(inFolder);
      } else {
        // A path, as the site sees it ("/menu").
        path = decodeURIComponent(new URL(address, 'https://site.invalid').pathname);
      }
    } catch {
      return null;
    }
    path = path.replace(/\.md$/, '').replace(/\/index$/, '/').replace(/(.)\/+$/, '$1') || '/';
    const lastPart = path.split('/').pop() ?? '';
    if (/\.[a-z0-9]+$/i.test(lastPart) && !lastPart.endsWith('.html')) {
      return null;
    }
    if (this.config.exclude.some((prefix) => path === prefix || path.startsWith(prefix.replace(/\/+$/, '') + '/'))) {
      return null;
    }
    return path;
  }

  /** One page as Markdown, or null when it isn't an HTML page agents may have. */
  page(address: string): Promise<SiteDocument | null> {
    const path = this.pagePath(address);
    if (path === null) {
      return Promise.resolve(null);
    }
    return this.remember(`page:${this.origin}${path}`, async () => {
      const response = await this.fetchOwn(path, 'text/html');
      if (!response || !response.ok || !(response.headers.get('content-type') ?? '').includes('text/html')) {
        return null;
      }
      const url = this.url(path);
      const converted = htmlToMarkdown(await response.text(), url, this.config);
      return { path, url, markdownUrl: this.markdownUrl(path), ...converted };
    });
  }

  /** Every page agents may have, from the config or the sitemap, at most maxPages. */
  pageList(): Promise<PageEntry[]> {
    return this.remember(`list:${this.origin}`, async () => {
      const listed = this.config.pages
        ? typeof this.config.pages === 'function'
          ? await this.config.pages()
          : this.config.pages
        : await this.pagesFromSitemap();

      const seen = new Set<string>();
      const pages: PageEntry[] = [];
      for (const entry of listed) {
        const path = this.pagePath(entry.path);
        if (path !== null && !seen.has(path)) {
          seen.add(path);
          pages.push({ ...entry, path });
        }
      }
      if (pages.length === 0 && this.pagePath('/') !== null) {
        pages.push({ path: '/' }); // No sitemap: the homepage at least.
      }
      return pages.slice(0, this.config.maxPages);
    });
  }

  /** Every listed page as Markdown (pages that can't be read are skipped). */
  documents(): Promise<SiteDocument[]> {
    return this.remember(`documents:${this.origin}`, async () => {
      const list = await this.pageList();
      const documents: Array<SiteDocument | null> = new Array(list.length).fill(null);
      let next = 0;
      const worker = async () => {
        while (next < list.length) {
          const index = next++;
          const entry = list[index];
          const document = await this.page(entry.path);
          if (document) {
            documents[index] = {
              ...document,
              title: entry.title ?? document.title,
              description: entry.description ?? document.description,
            };
          }
        }
      };
      await Promise.all(Array.from({ length: CONCURRENCY }, worker));
      return documents.filter((document): document is SiteDocument => document !== null);
    });
  }

  /** Fetches one of the site's own addresses, marked as ours. Null when it can't be reached. */
  async fetchOwn(path: string, accept: string): Promise<Response | null> {
    try {
      const response = await this.fetcher(this.url(path), {
        headers: { accept, [INTERNAL_HEADER]: 'fetch' },
        redirect: 'follow',
      });
      // A redirect to another site isn't one of our pages.
      if (response.url && new URL(response.url).origin !== new URL(this.origin).origin) {
        return null;
      }
      return response;
    } catch {
      return null;
    }
  }

  /** Pages listed in /sitemap.xml, following a sitemap index one level down. */
  private async pagesFromSitemap(): Promise<PageEntry[]> {
    const locations = async (path: string) => {
      const response = await this.fetchOwn(path, 'application/xml');
      if (!response?.ok) {
        return { isIndex: false, urls: [] as string[] };
      }
      const xml = await response.text();
      const urls = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((match) => decodeXml(match[1]));
      return { isIndex: /<sitemapindex[\s>]/.test(xml), urls };
    };

    const root = await locations('/sitemap.xml');
    let urls = root.urls;
    if (root.isIndex) {
      urls = [];
      for (const sitemap of root.urls.slice(0, 10)) {
        const path = this.sameSitePath(sitemap);
        if (path) {
          urls.push(...(await locations(path)).urls);
        }
      }
    }
    return urls.flatMap((url) => {
      const path = this.sameSitePath(url);
      return path ? [{ path }] : [];
    });
  }

  /** A sitemap address as a path on this site (inside its folder), or null. */
  private sameSitePath(address: string): string | null {
    try {
      const url = new URL(address);
      // The sitemap may say www. or http:// for the same site.
      const bare = (host: string) => host.replace(/^www\./, '');
      if (bare(url.hostname) !== bare(new URL(this.origin).hostname)) {
        return null;
      }
      const path = localPath(url.pathname, this.config.basePath);
      return this.config.basePath !== '' && path === url.pathname ? null : path;
    } catch {
      return null;
    }
  }

  private remember<T>(key: string, build: () => Promise<T>): Promise<T> {
    const now = Date.now();
    const kept = cache.get(key);
    if (kept && kept.expires > now) {
      return kept.value as Promise<T>;
    }
    const value = build();
    cache.set(key, { expires: now + this.config.cacheSeconds * 1000, value });
    // A failure isn't kept: the next request tries again.
    value.catch(() => cache.delete(key));
    return value;
  }
}


function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}
