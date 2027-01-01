import { Card as FumadocsCard, Cards } from "fumadocs-ui/components/card";
import { Step, Steps } from "fumadocs-ui/components/steps";
import defaultMdxComponents from "fumadocs-ui/mdx";
import type { MDXComponents } from "mdx/types";
import type { ComponentProps, ReactElement } from "react";

/**
 * Pages outside this app but on the same site (the API reference at /docs/api-reference) are plain links: next/link would
 * add the /docs base path a second time.
 */
export const isSiteLink = (href: unknown): href is string =>
  typeof href === "string" && href.startsWith("/docs/");

function Card(props: ComponentProps<typeof FumadocsCard>): ReactElement {
  if (!isSiteLink(props.href)) return <FumadocsCard {...props} />;
  const { href, ...rest } = props;
  return (
    <a href={href} className="no-underline">
      <FumadocsCard {...rest} className="hover:bg-fd-accent/80" />
    </a>
  );
}

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    Step,
    Steps,
    Cards,
    Card,
    ...components,
  } satisfies MDXComponents;
}

export const useMDXComponents = getMDXComponents;

declare global {
  type MDXProvidedComponents = ReturnType<typeof getMDXComponents>;
}
