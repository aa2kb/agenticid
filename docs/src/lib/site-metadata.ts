import type { Metadata } from "next";

/** The tags every docs page starts from. */
export const siteMetadata: Metadata = {
  icons: { icon: "/favicon.svg", apple: "/apple-touch-icon.png" },
  metadataBase: new URL("https://agenticid.cloud"),
  title: { default: "AgenticID Docs", template: "%s | AgenticID Docs" },
  description:
    "Guides, setup and the complete command-line reference for AgenticID: identity and email for AI agents.",
};

/** The tags of the page for an address that does not exist. */
export const missingPageMetadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: false },
};
