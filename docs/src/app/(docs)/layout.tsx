import { DocsLayout } from "fumadocs-ui/layouts/docs";
import type { ReactElement } from "react";

import { baseOptions } from "@/lib/base-options";
import { source } from "@/lib/source";

/** The sidebar and page frame around every guide. */
export default function Layout({ children }: LayoutProps<"/">): ReactElement {
  return (
    <DocsLayout tree={source.getPageTree()} {...baseOptions()}>
      {children}
    </DocsLayout>
  );
}
