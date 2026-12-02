import type { NextConfig } from "next";

// Every screen is per-user and behind a login, so pages render on each request.
// (cacheComponents / partial prerendering add nothing here and would force Suspense everywhere.)
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
