import { createMDX } from 'fumadocs-mdx/next';

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const config = {
  output: 'export',
  // Served at https://agenticid.cloud/docs (the Worker strips the prefix before it reads the files).
  basePath: '/docs',
  reactStrictMode: true,
};

export default withMDX(config);
