import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  basePath: '/ui',
  assetPrefix: '/ui',
  output: 'standalone',
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.spectrumdevs.com',
        pathname: '/**',
      },
    ],
  },
  // Ensure trailing slashes are handled properly
  trailingSlash: false,
};

export default nextConfig;
