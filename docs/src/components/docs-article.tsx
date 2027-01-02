import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { createPageLink } from "@/components/create-page-link";
import { createMdxComponents } from "@/lib/create-mdx-components";
import { describePage } from "@/lib/describe-page";
import { source } from "@/lib/source";
import { writeJsonLd } from "@/lib/write-json-ld";

/** One guide or command page, with its structured data for search engines. */
export async function DocsArticle({ params }: PageProps<"/[[...slug]]">): Promise<ReactElement> {
  const { slug } = await params;
  const page = source.getPage(slug);
  if (!page) notFound();
  const { body: Content, toc } = await page.data.load();
  return (
    <DocsPage toc={toc} full={page.data.full}>
      <script type="application/ld+json">{writeJsonLd(describePage(page))}</script>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody>
        <Content components={createMdxComponents({ a: createPageLink(page) })} />
      </DocsBody>
    </DocsPage>
  );
}
