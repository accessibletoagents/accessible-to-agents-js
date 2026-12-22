import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // BASE_PATH puts the site in a folder, as on accessibletoagents.com/demo/nextjs.
  basePath: process.env.BASE_PATH || undefined,
  // The demos share their content from ../shared, outside this folder.
  turbopack: { root: path.resolve(process.cwd(), '..') },
};

export default nextConfig;
