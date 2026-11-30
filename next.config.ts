import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Treat this project folder as the root, even if a stray package-lock.json exists in a parent folder.
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
