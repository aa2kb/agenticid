import { defineHandler } from "void";
import type { InferProps } from "void";

import { emailFromSearch, redirectFromSearch } from "@/lib/auth-links";
import "@/server/context";

export type Props = InferProps<typeof loader>;

/** Sign-in (also sign-up). Signed-in users with a name go straight to where they were heading. */
export const loader = defineHandler((c) => {
  const search = new URL(c.req.url).search;
  const redirectTo = redirectFromSearch(search);
  const user = c.get("currentUser");
  if (user?.firstName && user.lastName) return c.redirect(redirectTo as never);
  return { email: emailFromSearch(search) ?? "", redirectTo };
});
