import { Inter } from "next/font/google";
import type { ReactElement } from "react";

import { HEADER_CSS } from "../../shared/site-header";
import { DocsProvider } from "./docs-provider";
import { SiteHeader } from "./site-header";

import "../app/global.css";

const inter = Inter({
  subsets: ["latin"],
});

/** The frame of every docs page: the shared header, then the page with its theme and search. */
export function RootLayout({ children }: LayoutProps<"/">): ReactElement {
  return (
    <html lang="en" className={inter.className} suppressHydrationWarning>
      <head>
        <style>{HEADER_CSS}</style>
      </head>
      <body className="flex flex-col min-h-screen">
        <SiteHeader />
        <DocsProvider>{children}</DocsProvider>
      </body>
    </html>
  );
}
