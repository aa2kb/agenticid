import { z } from "zod";

import { logFailure } from "../log-failure";
import type { RoutingRequest } from "./routing-request";
import { routingRule } from "./routing-rule";
import type { Rule } from "./routing-rule";
import { routingUnavailable } from "./routing-unavailable";
import { waitFor } from "./wait-for";

type Info = Awaited<ReturnType<RoutingRequest>>["result_info"];
type Progress = { page: number; onPage: number; read: number };

const PAGE_SIZE = 100;
const MAX_PAGES = 60;
const RETRY_MS = 150;
const ruleList = z.array(routingRule);

function isLastPage(info: Info, { page, onPage, read }: Progress): boolean {
  const pages = info?.total_pages ?? 0;
  if (pages > 0) return page >= pages;
  if (typeof info?.total_count === "number") return read >= info.total_count;
  return onPage < PAGE_SIZE;
}

async function readAll(request: RoutingRequest): Promise<Rule[]> {
  const rules: Rule[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const { result, result_info: info } = await request(`?per_page=${PAGE_SIZE}&page=${page}`);
    const found = ruleList.safeParse(result);
    if (!found.success) throw routingUnavailable();
    rules.push(...found.data);
    if (isLastPage(info, { page, onPage: found.data.length, read: rules.length })) {
      if ((info?.total_count ?? rules.length) !== rules.length) throw routingUnavailable();
      return rules;
    }
  }
  throw routingUnavailable();
}

/** Every rule of the domain, never a part of them: it reads once more after a failure, then refuses. */
export async function listRules(request: RoutingRequest): Promise<Rule[]> {
  try {
    return await readAll(request);
  } catch (error) {
    logFailure("Mail routes will be read once more")(error);
    await waitFor(RETRY_MS);
    return readAll(request);
  }
}
