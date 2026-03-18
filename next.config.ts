import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  allowedDevOrigins: [
    'preview-chat-637b0021-77aa-4f47-97f4-7bcf7ad369b7.space.z.ai',
  ],
};

export default nextConfig;
