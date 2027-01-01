/**
 * `agenticid items …`: the permanent links and comments of. Every item has one
 * reference (`task/tk_…`, `row/<database>/<table>/<row>`) and one link; each command here is one operation of /v1/items.
 */
import { confirmed, enc, need, num, pos, query, show, str, YES } from "./helpers";
import type { Json } from "./helpers";
import { clip, table, when } from "./render";
import { CliError, EXIT } from "./types";
import type { Command, Flag } from "./types";

const REF_ARG = {
  name: "ref",
  description:
    "An item reference (task/tk_…, row/<database>/<table>/<row>, file/…) or its permanent link",
  required: true,
};
const lines = (rows: string[][], head: string[], empty: string) =>
  rows.length > 0 ? table(rows, head) : `${empty}\n`;
const PAGE: Flag[] = [
  { name: "limit", type: "number", description: "Comments per page (default 50, at most 100)" },
  { name: "cursor", type: "string", description: "`next` from the previous page" },
];
const refOf = (c: Parameters<Command["run"]>[0]) => {
  const ref = pos(c, 0);
  if (!ref) throw new CliError("usage", "Give the item's reference or permanent link", EXIT.usage);
  return ref;
};
const REF_FLAG: Flag = {
  name: "ref",
  type: "string",
  description:
    "Only for a row comment kept in the database's own timeline (cm_…): the row's reference",
};

export const itemCommands: Command[] = [
  {
    path: ["items", "resolve"],
    summary:
      "Open an item from its reference or permanent link: title, parent, breadcrumbs and whether you may comment",
    example: "agenticid items resolve https://app.agenticid.cloud/items/task/tk_abc123",
    positionals: [REF_ARG],
    flags: [],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `/v1/items/resolve${query({ ref: refOf(c) })}`)) as Json;
      const i = answer.item;
      show(
        c,
        answer,
        () =>
          `${i.typeLabel}  ${i.title}\nRef      ${i.ref}\nLink     ${i.url}\nParent   ${i.parent.label} (${i.parent.ref ?? i.parent.path})\nPath     ${i.breadcrumbs.map((b: Json) => b.label).join(" > ")}\nComment  ${i.access.comment ? "you may comment" : "read only"}\n`,
      );
    },
  },
  {
    path: ["items", "comments", "list"],
    summary: "List the comments and replies on an item, oldest first",
    example: "agenticid items comments list task/tk_abc123 --limit 20",
    positionals: [REF_ARG],
    flags: PAGE,
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/items/comments${query({ ref: refOf(c), limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(
        c,
        answer,
        () =>
          `${answer.item.title}  ${answer.item.url}\n${lines(
            answer.comments.map((m: Json) => [
              m.id,
              m.parentId ? `  re ${m.parentId}` : "",
              when(m.createdAt),
              m.author.name,
              m.removed ? "(removed)" : `${clip(m.body, 70)}${m.editedAt ? " (edited)" : ""}`,
            ]),
            ["ID", "REPLY TO", "WHEN", "BY", "COMMENT"],
            "No comments",
          )}${answer.next ? `More: --cursor ${answer.next}\n` : ""}`,
      );
    },
  },
  {
    path: ["items", "comments", "add"],
    summary: "Comment on an item, or reply to a comment of the same item",
    example:
      'agenticid items comments add task/tk_abc123 --body "Done, see the file" --reply-to ic_abc123',
    positionals: [REF_ARG],
    flags: [
      { name: "body", type: "string", description: "The comment text" },
      { name: "reply-to", type: "string", description: "The id of the comment to reply to" },
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("POST", "/v1/items/comments", {
        ref: refOf(c),
        body: need(c, "body"),
        ...(str(c, "reply-to") ? { parentId: str(c, "reply-to") } : {}),
      })) as Json;
      show(c, answer, () => `Added ${answer.comment.id}\n`);
    },
  },
  {
    path: ["items", "comments", "edit"],
    summary: "Edit your comment",
    example: 'agenticid items comments edit ic_abc123 --body "Done, see plan.txt"',
    positionals: [{ name: "comment", description: "The comment id (ic_…)", required: true }],
    flags: [{ name: "body", type: "string", description: "The new text" }, REF_FLAG],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("PATCH", `/v1/items/comments/${enc(c, 0)}`, {
        body: need(c, "body"),
        ...(str(c, "ref") ? { ref: str(c, "ref") } : {}),
      })) as Json;
      show(c, answer, () => `Edited ${answer.comment.id}\n`);
    },
  },
  {
    path: ["items", "comments", "remove"],
    summary: "Remove your comment (replies stay in place)",
    example: "agenticid items comments remove ic_abc123 --yes",
    positionals: [{ name: "comment", description: "The comment id (ic_…)", required: true }],
    flags: [REF_FLAG, YES],
    auth: true,
    run: async (c) => {
      confirmed(c, "Removing a comment");
      const answer = (await c.call(
        "DELETE",
        `/v1/items/comments/${enc(c, 0)}${query({ ref: str(c, "ref") })}`,
      )) as Json;
      show(c, answer, () => `Removed ${answer.id}\n`);
    },
  },
];
