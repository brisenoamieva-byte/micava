import type { NextConfig } from "next";
import path from "path";

const projectRoot = path.resolve(__dirname);

const nextConfig: NextConfig = {
  // Avoid picking up C:\Users\brise\package-lock.json as monorepo root
  outputFileTracingRoot: projectRoot,
  turbopack: {
    root: projectRoot,
  },
  // Nobody may show Cavatale inside another page, and files are only what they say they are.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
  ],
};

export default nextConfig;
