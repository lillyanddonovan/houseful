import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    turbopackPluginRuntimeStrategy: "forceWorkerThreads",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      {
        source: "/app/rooms",
        destination: "/app/areas",
        permanent: true,
      },
      {
        source: "/app/rooms/:path*",
        destination: "/app/areas/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
