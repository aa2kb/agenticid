import type { Item } from "@/lib/api/operations";

import { request } from "../../api/request";
import { REF_ARGUMENT } from "../../items/item-arguments";
import { readReference } from "../../items/read-reference";
import { drawCard } from "../../output/draw-card";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

function describeItem(item: Item): string {
  const { parent, breadcrumbs, access } = item;
  return drawCard({
    heading: `${item.typeLabel}  ${item.title}`,
    fields: [
      ["Ref", item.ref],
      ["Link", item.url],
      ["Parent", `${parent.label} (${parent.ref ?? parent.path})`],
      ["Path", breadcrumbs.map(({ label }) => label).join(" > ")],
      ["Comment", access.comment ? "you may comment" : "read only"],
    ],
  });
}

/** `agenticid items resolve`. */
export const itemsResolve: Command = {
  path: ["items", "resolve"],
  summary:
    "Open an item from its reference or permanent link: title, parent, breadcrumbs and whether you may comment",
  example: "agenticid items resolve https://app.agenticid.cloud/items/task/tk_abc123",
  positionals: [REF_ARGUMENT],
  flags: [],
  auth: true,
  run: async (context) => {
    const query = { ref: readReference(context) };
    const answer = await request(context, "GET /v1/items/resolve", { query });
    showAnswer(context, answer, () => describeItem(answer.item));
  },
};
