import { z } from "zod";

import { MAIL_DOMAIN } from "@/lib/brand";
import type { Rule } from "@/server/mail/routing-rule";

/** The mail zone of these tests. */
export const ZONE = "1".repeat(32);

/** The provider's side: its rules, the writes it received and how many of the next ones it refuses. */
export type Provider = { rules: Rule[]; writes: number; failed: number };

/** A rule the app did not make. */
export function unmanagedRule(index: number): Rule {
  return {
    id: index.toString(16).padStart(32, "0"),
    name: "unmanaged",
    enabled: true,
    matchers: [{ type: "literal", field: "to", value: `other${index}@${MAIL_DOMAIN}` }],
    actions: [{ type: "worker", value: ["agenticid"] }],
  };
}

function refuseUnexpected(url: URL, init: RequestInit): void {
  if (
    init.redirect !== "manual" ||
    url.origin !== "https://api.cloudflare.com" ||
    !url.pathname.startsWith(`/client/v4/zones/${ZONE}/email/routing/rules`) ||
    new Headers(init.headers).get("authorization") !== "Bearer fixture"
  ) {
    throw new Error(`Unexpected mail routing request: ${url.href}`);
  }
}

function listRules({ rules }: Provider, url: URL): Response {
  const start = (Number(url.searchParams.get("page")) - 1) * 100;
  return Response.json({
    success: true,
    result: rules.slice(start, start + 100),
    result_info: { total_count: rules.length },
  });
}

function saveRule(provider: Provider, body: unknown): Response {
  provider.writes += 1;
  const refused = provider.failed > 0;
  provider.failed -= 1;
  if (refused) return Response.json({ success: false }, { status: 503 });
  const changes = JSON.parse(z.string().parse(body)) as Partial<Rule>;
  const rule: Rule = { ...unmanagedRule(provider.writes), ...changes };
  provider.rules.push(rule);
  return Response.json({ success: true, result: rule });
}

/** Answers the mail routing calls of the app from the provider's rules. */
export function providerFetch(
  provider: Provider,
): (address: string, init: RequestInit) => Promise<Response> {
  return async (address: string, init: RequestInit): Promise<Response> => {
    const url = new URL(address);
    refuseUnexpected(url, init);
    if (init.method === "GET") return listRules(provider, url);
    if (init.method === "DELETE") {
      provider.rules = provider.rules.filter(({ id }) => !address.endsWith(`/${id}`));
      return Response.json({ success: true, result: {} });
    }
    return saveRule(provider, init.body);
  };
}
