"use client";
import { RootProvider } from "fumadocs-ui/provider/next";
import type { ReactElement, ReactNode } from "react";

import { DocsSearchDialog } from "./search-dialog";

/** The theme and search around every docs page. */
export function DocsProvider({ children }: { children: ReactNode }): ReactElement {
  return <RootProvider search={{ SearchDialog: DocsSearchDialog }}>{children}</RootProvider>;
}
