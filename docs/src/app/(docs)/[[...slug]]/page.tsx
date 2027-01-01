import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import { createRelativeLink } from "fumadocs-ui/mdx";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactElement } from "react";

import { getMDXComponents, isSiteLink } from "@/components/mdx";
import { pageJsonLd, pageMetadata } from "@/lib/seo";
import { source } from "@/lib/source";

export default async function Page(props: PageProps<"/[[...slug]]">): Promise<ReactElement> {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  const { body: MDX, toc } = await page.data.load();
  const RelativeLink = createRelativeLink(source, page);

  // Breadcrumbs for the structured data: each folder on the way, then the page itself.
  const trail = (params.slug ?? []).map((_, i, all) => {
    const url = `/${all.slice(0, i + 1).join("/")}`;
    return { name: source.getPage(all.slice(0, i + 1))?.data.title ?? all[i]!, url };
  });
  const jsonLd = pageJsonLd(page.data.title, page.data.description ?? "", page.url, trail);

  return (
    <DocsPage toc={toc} full={page.data.full}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription>{page.data.description}</DocsDescription>
      <DocsBody>
        <MDX
          components={getMDXComponents({
            // this allows you to link to other pages with relative file paths
            a: ({ children, ...props }) =>
              isSiteLink(props.href) ? (
                <a {...props}>{children}</a>
              ) : (
                <RelativeLink {...props}>{children}</RelativeLink>
              ),
          })}
        />
      </DocsBody>
    </DocsPage>
  );
}

export async function generateStaticParams(): Promise<
  (Record<"slug", string[]> & Record<"lang", string>)[]
> {
  return source.generateParams();
}

export async function generateMetadata(props: PageProps<"/[[...slug]]">): Promise<Metadata> {
  const params = await props.params;
  const page = source.getPage(params.slug);
  if (!page) notFound();

  return pageMetadata(page.data.title, page.data.description ?? "", page.url);
}
