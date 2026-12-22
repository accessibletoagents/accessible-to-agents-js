import type { MetadataRoute } from 'next';

const base = process.env.SITE_URL ?? 'http://localhost:3210';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['/', '/menu', '/opening-times', '/about'].map((path) => ({ url: base + path }));
}
