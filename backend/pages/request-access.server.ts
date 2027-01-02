import { defineHandler } from "void";
import type { InferProps } from "void";

import { emailFromSearch } from "@/lib/sign-in/email-from-search";

export type Props = InferProps<typeof loader>;

/** The waiting list page. `?email=` pre-fills the address. */
export const loader = defineHandler((c) => ({
  email: emailFromSearch(new URL(c.req.url).search) ?? "",
}));
