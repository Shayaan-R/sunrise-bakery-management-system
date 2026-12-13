import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // Treat this project folder as the root, even if a stray package-lock.json exists in a parent folder.
  outputFileTracingRoot: path.join(__dirname),
  // Product photos are uploaded through a server action; the service allows up to 2 MB per photo.
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  // Hide the development badge: it sits over the sidebar's Sign out button and shows in screenshots.
  devIndicators: false,
  // Product photos are served by /product-image/[id]; ?v= changes when a photo is replaced.
  images: { localPatterns: [{ pathname: "/product-image/**" }] },
};

export default nextConfig;
