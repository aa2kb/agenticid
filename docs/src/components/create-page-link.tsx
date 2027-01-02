import { createRelativeLink } from "fumadocs-ui/mdx";
import type { ComponentProps, FunctionComponent } from "react";

import { isSiteLink } from "@/lib/is-site-link";
import { source } from "@/lib/source";
import type { GuidePage } from "@/lib/source";

/** Creates the link component of one page, which can link to other pages by their relative file path. */
export function createPageLink(page: GuidePage): FunctionComponent<ComponentProps<"a">> {
  const RelativeLink = createRelativeLink(source, page);
  return function PageLink({ children, ...props }) {
    return isSiteLink(props.href) ? (
      <a {...props}>{children}</a>
    ) : (
      <RelativeLink {...props}>{children}</RelativeLink>
    );
  };
}
