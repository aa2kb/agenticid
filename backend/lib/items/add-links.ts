import { isRecord } from "@/lib/is-record";
import { itemUrl } from "@/lib/items/item-url";

import { LINK_RULES } from "./link-rules";
import type { ItemLink } from "./link-rules";

/** The item with its `url` and `parent`. A field the answer already has stays as it is. */
function linked(
  item: unknown,
  linkOf: (fields: Record<string, unknown>) => ItemLink | null,
): unknown {
  const link = isRecord(item) ? linkOf(item) : null;
  if (!isRecord(item) || !link) return item;
  return { ...item, url: item.url ?? itemUrl(link.ref), parent: item.parent ?? link.parent };
}

/** An answer with the link fields on each item in it. An answer without items comes back as it is. */
export function addLinks(
  path: string,
  answer: Record<string, unknown>,
  agentId: string | null,
): Record<string, unknown> {
  const tail = path.replace(/^\/(v1|api)(?=\/)/, "").replace(/\/+$/, "");
  const rule = LINK_RULES.find(({ match }) => match.test(tail));
  if (!rule) return answer;
  const place = { ids: rule.match.exec(tail)?.slice(1) ?? [], agentId };
  const links = Object.entries(rule.fields)
    .filter(([name]) => Object.hasOwn(answer, name))
    .map(([name, linkOf]) => {
      const held = answer[name];
      const withLink = (item: unknown): unknown => linked(item, (fields) => linkOf(fields, place));
      const items: readonly unknown[] | null = Array.isArray(held) ? held : null;
      return [name, items ? items.map((item) => withLink(item)) : withLink(held)] as const;
    });
  return { ...answer, ...Object.fromEntries(links) };
}
