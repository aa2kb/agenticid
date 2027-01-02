import { defineHandler } from "void";
import type { InferProps } from "void";

import { emailFromSearch, redirectFromSearch } from "@/lib/auth-links";
import { redirectTo } from "@/server/answers/redirect-to";
import "@/server/context";

export type Props = InferProps<typeof loader>;

/** Sign-in (also sign-up). Signed-in users with a name go straight to where they were heading. */
export const loader = defineHandler((c) => {
  const search = new URL(c.req.url).search;
  const target = redirectFromSearch(search);
  const user = c.get("currentUser");
  if (user?.firstName && user.lastName) return redirectTo(c, target);
  return { email: emailFromSearch(search) ?? "", redirectTo: target };
});
