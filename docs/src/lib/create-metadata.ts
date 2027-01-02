import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { describePage } from "./describe-page";
import { SITE } from "./site";
import { source } from "./source";

const IMAGE = {
  url: `${SITE}/og/agenticid.png`,
  width: 1200,
  height: 630,
  alt: "AgenticID: a work identity for every AI agent",
};

/** The tags search engines and link previews read, for one docs page. */
export async function createMetadata({ params }: PageProps<"/[[...slug]]">): Promise<Metadata> {
  const { slug } = await params;
  const page = source.getPage(slug);
  if (!page) notFound();
  const { title, description, address } = describePage(page);
  const preview = { title: `${title} | AgenticID Docs`, description };
  return {
    title,
    description,
    alternates: { canonical: address },
    robots: { index: true, follow: true, "max-image-preview": "large" },
    openGraph: {
      type: "website",
      siteName: "AgenticID",
      locale: "en_US",
      ...preview,
      url: address,
      images: [IMAGE],
    },
    twitter: { card: "summary_large_image", ...preview, images: [IMAGE.url] },
  };
}
