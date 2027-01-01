import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { Provider } from "@/components/provider";

import { HEADER_CSS, HEADER_HTML, HEADER_JS } from "../../shared/site-header.mjs";

import "./global.css";

const inter = Inter({
  subsets: ["latin"],
});

export const metadata: Metadata = {
  icons: { icon: "/favicon.svg", apple: "/apple-touch-icon.png" },
  metadataBase: new URL("https://agenticid.cloud"),
  title: { default: "AgenticID Docs", template: "%s | AgenticID Docs" },
  description:
    "Guides, setup and the complete command-line reference for AgenticID: identity and email for AI agents.",
};

export default function Layout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={inter.className} suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: HEADER_CSS }} />
      </head>
      <body className="flex flex-col min-h-screen">
        {/* The same header as the API reference page (shared/site-header.mjs). */}
        <div
          style={{ display: "contents" }}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: `${HEADER_HTML}<script>${HEADER_JS}</script>` }}
        />
        <Provider>{children}</Provider>
      </body>
    </html>
  );
}
