import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";

import { appName } from "./shared";

export function baseOptions(): BaseLayoutProps {
  return {
    // The brand, the Guides / CLI Reference / API Reference navigation and the Console link live in the shared header
    // above this layout (shared/site-header.mjs), so they are the same on the API reference page.
    nav: {
      title: appName,
      url: "/",
    },
  };
}
