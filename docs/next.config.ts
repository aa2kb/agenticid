import { createMDX } from "fumadocs-mdx/next";
import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export",
  // Served at https://agenticid.cloud/docs (the Worker strips the prefix before it reads the files).
  basePath: "/docs",
  reactStrictMode: true,
};

export default createMDX()(config);
