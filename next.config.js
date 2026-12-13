/** @type {import('next').NextConfig} */
const nextConfig = {
  // The repo lives inside a workspace that has its own package-lock.json; pin the root here.
  turbopack: {
    root: __dirname,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "api.microlink.io",
      },
    ],
  },
};

module.exports = nextConfig;
