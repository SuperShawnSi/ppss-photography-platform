import type { NextConfig } from "next";

const publicHost = process.env.NEXT_PUBLIC_R2_PUBLIC_DOMAIN ?? process.env.R2_PUBLIC_DOMAIN;
const privateHost =
  process.env.R2_PRIVATE_BUCKET_NAME && process.env.R2_ACCOUNT_ID
    ? `${process.env.R2_PRIVATE_BUCKET_NAME}.${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`
    : null;

const remotePatterns = [publicHost, privateHost]
  .filter((hostname): hostname is string => Boolean(hostname))
  .map((hostname) => ({
    protocol: "https" as const,
    hostname,
    pathname: "/**",
  }));

const nextConfig: NextConfig = {
  experimental: {
    proxyClientMaxBodySize: "30mb",
  },
  images: {
    unoptimized: true,
    remotePatterns,
  },
};

export default nextConfig;
