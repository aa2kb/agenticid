/** Literal inbound routes. A valid route never replaces the D1 recipient check. */
import { env } from "void/env";

import { MAIL_DOMAIN } from "@/lib/brand";

import { ApiProblem } from "../api/problem";
import { logFailure } from "../log-failure";

export type Box = { id: string; address: string };
type Matcher = { type: string; field?: string; value?: string };
export type Rule = {
  id: string;
  name: string;
  enabled: boolean;
  matchers: Matcher[];
  actions: { type: string; value?: string[] }[];
};
type Reply<T> = {
  success: boolean;
  result: T;
  result_info?: { total_pages?: number; total_count?: number };
  errors?: { message?: string }[];
};
const limit = 200;
const prefix = "AgenticID mailbox ";
const unavailable = (): ApiProblem =>
  new ApiProblem(503, "mail_routing_unavailable", "Mail routing is unavailable. Retry shortly.");
const capacity = (): ApiProblem =>
  new ApiProblem(
    409,
    "mail_routing_limit",
    "This mail domain has reached its limit of 200 routing rules. Contact the operator.",
  );
const addressOf = (r: Rule): string | undefined =>
  r.matchers.length === 1 && r.matchers[0]?.type === "literal" && r.matchers[0].field === "to"
    ? r.matchers[0].value?.toLowerCase()
    : undefined;
export const owner = (r: Rule): RegExpExecArray | null =>
  /^AgenticID mailbox (mbx?_[a-zA-Z0-9_-]{1,64})(?: ([0-9]{13}))?$/.exec(r.name ?? "");
export const fresh = (r: Rule): boolean => Number(owner(r)?.[2] ?? 0) > Date.now() - 120_000;
export function owned(r: Rule): boolean | undefined {
  const dest = r.actions[0];
  return (
    Boolean(owner(r)) &&
    addressOf(r)?.endsWith(`@${MAIL_DOMAIN}`) &&
    r.actions.length === 1 &&
    dest?.type === "worker" &&
    dest.value?.length === 1 &&
    dest.value[0] === "agenticid"
  );
}
export const matches = (r: Rule, box: Box): boolean =>
  Boolean(owned(r)) && owner(r)?.[1] === box.id && addressOf(r) === box.address;

export function routing() {
  const zone = env.MAIL_ROUTING_ZONE_ID;
  const token = env.MAIL_ROUTING_TOKEN;
  // Local and self-hosted installations can manage their own inbound provider.
  if (!zone && !token && env.MAIL_DELIVERY !== "on") return null;
  if (!zone || !/^[a-f0-9]{32}$/.test(zone) || !token) throw unavailable();
  return client(zone, token);
}

export function client(zone: string, token: string, send: typeof fetch = fetch) {
  const endpoint = `https://api.cloudflare.com/client/v4/zones/${zone}/email/routing/rules`;
  async function request<T>(path: string, method = "GET", body?: object): Promise<Reply<T>> {
    try {
      const response = await send(endpoint + path, {
        method,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        // Never follow a redirect with the zone credential. Workers support manual mode on all compatibility dates.
        redirect: "manual",
        signal: AbortSignal.timeout(6000),
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (response.status >= 300 && response.status < 400) throw unavailable();
      const reply = (await response.json()) as Reply<T>;
      if (response.ok && reply.success) return reply;
      if (
        reply.errors?.some((x) =>
          /(?:maximum|limit|too many).*(?:rule|200)|rule.*(?:limit|maximum)/i.test(x.message ?? ""),
        )
      ) {
        throw capacity();
      }
    } catch (error) {
      if (error instanceof ApiProblem) throw error;
    }
    throw unavailable();
  }
  async function readAll(): Promise<Rule[]> {
    const rows: Rule[] = [];
    for (let page = 1; page <= 60; page++) {
      const { result, result_info: info } = await request<Rule[]>(`?per_page=100&page=${page}`);
      if (!Array.isArray(result)) throw unavailable();
      rows.push(...result);
      if (
        info?.total_pages
          ? page >= info.total_pages
          : info?.total_count !== undefined
            ? rows.length >= info.total_count
            : result.length < 100
      ) {
        if (info?.total_count !== undefined && info.total_count !== rows.length) {
          throw unavailable();
        }
        const count = rows.filter((r) => addressOf(r)?.endsWith(`@${MAIL_DOMAIN}`)).length;
        if (count >= 150) console.warn("Mail routing capacity", { count, limit });
        return rows;
      }
    }
    throw unavailable();
  }
  async function list(): Promise<Rule[]> {
    return readAll().catch(async (error: unknown) => {
      logFailure("Mail routes will be read once more")(error);
      await new Promise((resolve) => setTimeout(resolve, 150));
      return readAll();
    });
  }
  async function ensure(box: Box, rows: Rule[]): Promise<void> {
    if (!box.address.endsWith(`@${MAIL_DOMAIN}`) || !/^mbx?_[a-zA-Z0-9_-]{1,64}$/.test(box.id)) {
      throw unavailable();
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const found = rows.find((r) => addressOf(r) === box.address);
      if (found) {
        if (matches(found, box) && found.enabled) return;
        if (!matches(found, box) || !/^[a-f0-9]{32}$/.test(found.id)) throw unavailable();
      }
      const count = rows.filter((r) => addressOf(r)?.endsWith(`@${MAIL_DOMAIN}`)).length;
      if (!found && count >= limit) throw capacity();
      try {
        const { result } = await request<Rule>(
          found ? `/${found.id}` : "",
          found ? "PUT" : "POST",
          {
            name: `${prefix + box.id} ${Date.now()}`,
            enabled: true,
            matchers: [{ type: "literal", field: "to", value: box.address }],
            actions: [{ type: "worker", value: ["agenticid"] }],
          },
        );
        if (!result?.enabled || !matches(result, box)) throw unavailable();
        if (found) Object.assign(found, result);
        else rows.push(result);
        if (!found && count + 1 === 150) {
          console.warn("Mail routing capacity", { count: 150, limit });
        }
        return;
      } catch (error) {
        if (error instanceof ApiProblem && error.code === "mail_routing_limit") throw error;
        // A timeout can follow a committed write. Re-read before retrying.
        await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
        const current = await list();
        rows.splice(0, rows.length, ...current);
        if (rows.some((r) => r.enabled && matches(r, box))) return;
      }
    }
    throw unavailable();
  }
  async function remove(rule: Rule): Promise<void> {
    if (!owned(rule) || !/^[0-9a-f]{32}$/.test(rule.id)) throw unavailable();
    await request(`/${rule.id}`, "DELETE");
  }
  return { list, ensure, remove };
}
