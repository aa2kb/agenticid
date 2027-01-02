import { Card } from "fumadocs-ui/components/card";
import type { ComponentProps, ReactElement } from "react";

import { isSiteLink } from "@/lib/is-site-link";

/** The stock card, as a plain link when it leads to a page outside this app. */
export function MdxCard(props: ComponentProps<typeof Card>): ReactElement {
  if (!isSiteLink(props.href)) return <Card {...props} />;
  const { href, ...rest } = props;
  return (
    <a href={href} className="no-underline">
      <Card {...rest} className="hover:bg-fd-accent/80" />
    </a>
  );
}
