import { defineHandler, defineHead, type InferProps } from "void";
import { isSiteHost } from "@/lib/hosts";
import { landingHead } from "@/lib/seo/pages";
import { homePage } from "@/server/console";
import { signInPath } from "@/server/guards";

export type Props = InferProps<typeof loader>;

/**
 * `/` is two pages (docs/domains.md): the landing page on the apex, the console's home everywhere else (the app host,
 * self-hosted servers, previews). The console home sends visitors to sign-in and back here.
 */
export const loader = defineHandler(async (c) => {
  const url = new URL(c.req.url);
  if (isSiteHost(url)) return { screen: "landing" as const };
  const user = c.get("currentUser");
  if (!user) return c.redirect(signInPath(url.pathname + url.search) as never);
  return { screen: "app" as const, ...(await homePage(user, c.get("orgId"), c.get("orgRole"))) };
});

export const head = defineHead<Props>((_c, props) => (props.screen === "landing" ? landingHead() : { title: "AgenticID" }));
