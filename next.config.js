/** @type {import('next').NextConfig} */
const nextConfig = {
  // The repo lives inside a workspace that has its own package-lock.json; pin the root here.
  turbopack: {
    root: import.meta.dirname,
  },
  async headers() {
    return [
      {
        // Textures and images live under a versioned folder and never change in place, so a returning visitor
        // does not ask for them again. A changed file goes under a new version folder, and the content points at it.
        source: '/space/v:version/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        // The editor is private: never cached, never indexed. (Its Route Handlers set the same on their responses.)
        source: '/edit',
        headers: [
          { key: 'Cache-Control', value: 'no-store' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ];
  },
};

export default nextConfig;
