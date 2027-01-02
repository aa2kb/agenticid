import type { DeveloperSite } from "@/lib/hosts/developer-sites";
import { siteAssetPath } from "@/lib/hosts/site-asset-path";
import { siteBasePath } from "@/lib/hosts/site-base-path";

import { isRedirect } from "../answers/is-redirect";
import { fetchAsset } from "./fetch-asset";
import { referencePage } from "./reference-page";
import { siteNotFound } from "./site-not-found";
import { siteRedirect } from "./site-redirect";
import type { StaticAssets } from "./static-assets";

const HASHED_FILES = `${siteBasePath("docs")}/_next/static/`;

const isHtml = ({ headers }: Response): boolean =>
  (headers.get("content-type") ?? "").includes("text/html");

/** A file as it is. Fumadocs' hashed build files never change. */
function siteFile(answer: Response, method: string, pathname: string): Response {
  const headers = new Headers(answer.headers);
  if (pathname.startsWith(HASHED_FILES)) {
    headers.set("cache-control", "public, max-age=31536000, immutable");
  }
  const { status, statusText } = answer;
  return new Response(method === "HEAD" ? null : answer.body, { status, statusText, headers });
}

/** Serves one file of a developer site (apex /docs, /docs/api-reference) from the static assets (public/_sites/<site>/), or its own 404 page. */
export async function serveSite(
  assets: StaticAssets,
  site: DeveloperSite,
  request: Request,
): Promise<Response> {
  const { method } = request;
  if (method !== "GET" && method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const url = new URL(request.url);
  const answer = await fetchAsset(assets, new URL(siteAssetPath(site, url.pathname), url), request);
  if (isRedirect(answer)) return siteRedirect(site, answer, url);
  if (answer.status === 404) return siteNotFound(assets, site, request);
  if (site === "api-reference" && isHtml(answer)) return referencePage(answer, method);
  return siteFile(answer, method, url.pathname);
}
