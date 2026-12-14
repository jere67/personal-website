import { randomUUID } from 'node:crypto';

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    // A value fixed for each build and written into its server code. lib/content/index.ts puts it in the cache
    // key of the content read, so every build reads the newest revision from the database instead of reusing a
    // read cached by an earlier build, which could predate a save made without revalidating.
    CONTENT_BUILD: randomUUID(),
  },
  // The repo lives inside a workspace that has its own package-lock.json; pin the root here.
  turbopack: {
    root: import.meta.dirname,
  },
  async headers() {
    return [
      {
        // Textures and images live under a versioned folder and never change in place, so a returning visitor
        // does not ask for them again. A changed file goes under a new version folder (see lib/assets.ts).
        source: '/space/v:version/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
};

export default nextConfig;
