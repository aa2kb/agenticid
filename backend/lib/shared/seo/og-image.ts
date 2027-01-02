import { SITE_URL } from "@/lib/brand";

/** The preview picture of every page that has none of its own. */
export const OG_IMAGE = {
  url: `${SITE_URL}/og/agenticid.png`,
  width: 1200,
  height: 630,
  alt: "AgenticID: a work identity for every AI agent",
} as const;
