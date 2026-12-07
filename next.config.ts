import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Nothing special needed. Note: Vercel caps request bodies at ~4.5 MB,
  // which is why photos are shrunk in the browser before upload.
};

export default nextConfig;
