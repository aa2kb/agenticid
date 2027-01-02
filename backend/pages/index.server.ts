import { defineHandler, defineHead } from "void";
import type { InferProps } from "void";

import { isSiteHost } from "@/lib/hosts/is-site-host";
import { notFoundHead } from "@/lib/seo/pages";
import { redirectTo } from "@/server/answers/redirect-to";
import { homePage } from "@/server/console/home-page";
import { screenUrl } from "@/server/screen-url";
import { signInPath } from "@/server/sign-in-path";

export type Props = InferProps<typeof loader>;

/**
 * `/` is the console's home (the app host, self-hosted servers, previews). The apex `/` is the landing page, which the
 * landing repo's own Worker serves in front of this one (docs/domains.md); should a request for it reach this Worker, it
 * is a real 404, never the console or a redirect to the app. The console home sends visitors to sign-in and back here.
 */
export const loader = defineHandler(async (c) => {
  const url = screenUrl(new URL(c.req.url));
  if (isSiteHost(url)) return c.notFound();
  const user = c.get("currentUser");
  if (!user) return redirectTo(c, signInPath(url.pathname + url.search));
  return homePage(user, c.get("orgId"), c.get("orgRole"));
});

export const head = defineHead((c) =>
  isSiteHost(new URL(c.req.url)) ? notFoundHead() : { title: "AgenticID" },
);
