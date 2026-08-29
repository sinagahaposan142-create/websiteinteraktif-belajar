import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: [
    "@belajargratis/api",
    "@belajargratis/database",
    "@belajargratis/logger",
    "@belajargratis/shared-types",
    "@belajargratis/ui",
    "@belajargratis/utils",
    "@belajargratis/validation",
  ],
};

export default nextConfig;
