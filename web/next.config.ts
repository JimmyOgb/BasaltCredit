import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep COOP/COEP unset so MetaMask & browser wallet popups never break;
  // @zama-fhe/sdk web() runs cleanly in single-thread WASM fallback without SharedArrayBuffer.
  reactStrictMode: true,
  outputFileTracingRoot: path.join(__dirname),
  images: {
    unoptimized: true,
  },
  webpack: (config) => {
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
      layers: true,
    };
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      net: false,
      tls: false,
      path: false,
      crypto: false,
    };
    return config;
  },
};

export default nextConfig;
