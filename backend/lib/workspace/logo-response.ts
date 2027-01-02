import { workspaceBranding as brands } from "@schema";
import { eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import { logoBytes } from "./logo";

/** The published logo behind a link. Changing or resetting a logo ends its old link. */
export async function logoResponse(token: string): Promise<Response> {
  const [row] = await db
    .select({ logo: brands.logo })
    .from(brands)
    .where(eq(brands.logoToken, token))
    .limit(1);
  if (!row?.logo) throw notFound();
  const { type, bytes } = logoBytes(row.logo);
  return new Response(bytes, {
    headers: {
      "content-type": type,
      "content-security-policy": "default-src 'none'; sandbox",
      "x-content-type-options": "nosniff",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  });
}
