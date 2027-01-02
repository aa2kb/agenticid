import { Cards } from "fumadocs-ui/components/card";
import { Step, Steps } from "fumadocs-ui/components/steps";
import defaultMdxComponents from "fumadocs-ui/mdx";
import type { MDXComponents } from "mdx/types";

import { MdxCard } from "@/components/mdx-card";

/** The components a guide can use, with the ones that depend on the page. */
export function createMdxComponents(components: MDXComponents): MDXComponents {
  return { ...defaultMdxComponents, Step, Steps, Cards, Card: MdxCard, ...components };
}
