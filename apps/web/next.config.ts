import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Native addon: keep it out of the bundler and load it from node_modules at runtime.
  serverExternalPackages: ["@node-rs/argon2"],
  transpilePackages: [
    "@belajargratis/ai",
    "@belajargratis/analytics",
    "@belajargratis/api",
    "@belajargratis/auth",
    "@belajargratis/config",
    "@belajargratis/database",
    "@belajargratis/gamification-engine",
    "@belajargratis/live-quiz",
    "@belajargratis/logger",
    "@belajargratis/quiz-engine",
    "@belajargratis/shared-types",
    "@belajargratis/ui",
    "@belajargratis/utils",
    "@belajargratis/validation",
  ],
};

export default nextConfig;
