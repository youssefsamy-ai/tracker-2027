import type { NextConfig } from "next";

// GitHub Pages serves a project site from /<repository>. Set NEXT_PUBLIC_BASE_PATH there.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  images: { unoptimized: true },
};

export default nextConfig;
