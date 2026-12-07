import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The Admin SDK must stay on the server and be loaded by Node, not bundled.
  serverExternalPackages: ["firebase-admin"],
};

export default nextConfig;
