import type { MetadataRoute } from 'next';
import bakery from '../../shared/bakery.json';

// The package lists pages from here (/sitemap.xml) for llms.txt and search.
const site = process.env.SITE_URL ?? 'http://localhost:3210';

export default function sitemap(): MetadataRoute.Sitemap {
  return bakery.pages.map((page) => ({ url: site + (page.path === '/' ? '' : page.path) }));
}
