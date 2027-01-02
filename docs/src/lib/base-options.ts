import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";

/**
 * The options of the docs layout. The brand, the Guides / CLI Reference / API Reference navigation and the Console link
 * live in the shared header above it (shared/site-header.ts), so they are the same on the API reference page.
 */
export function baseOptions(): BaseLayoutProps {
  return { nav: { title: "Documentation", url: "/" } };
}
