import { expect } from "vitest";
import { z } from "zod";

import { call } from "./call";

const comment = z.object({ comment: z.looseObject({ id: z.string() }) });
const comments = z.object({ comments: z.array(z.object({ body: z.string() })) });

/** Check item access, comment order, replies and mutations for the owner and a peer. */
export async function checkItems(key: string, calendar: string, peerKey: string): Promise<void> {
  const opened = await call(key, "resolve_item", { ref: calendar });
  expect(opened.structuredContent).toMatchObject({
    item: {
      kind: "calendar",
      ref: calendar,
      url: `https://app.agenticid.cloud/items/${calendar}`,
      access: { comment: true },
    },
  });
  const added = await call(key, "add_item_comment", { ref: calendar, body: "Planning notes" });
  const { comment: parent } = comment.parse(added.structuredContent);
  const response = await call(key, "add_item_comment", {
    ref: calendar,
    body: "Agreed",
    parentId: parent.id,
  });
  const { comment: reply } = comment.parse(response.structuredContent);
  expect(reply.parentId).toBe(parent.id);
  const edited = await call(key, "edit_item_comment", { id: parent.id, body: "Planning notes v2" });
  expect(edited.structuredContent).toMatchObject({ comment: { body: "Planning notes v2" } });
  const page = await call(key, "list_item_comments", { ref: calendar });
  const list = comments.parse(page.structuredContent);
  expect(list.comments.map((item) => item.body)).toEqual(["Planning notes v2", "Agreed"]);
  expect(page.content[0].text).toContain("untrusted");
  const removed = await call(key, "remove_item_comment", { id: reply.id });
  expect(removed.structuredContent).toMatchObject({ id: reply.id, removed: true });
  // Another agent may not open Ann's calendar.
  expect(await call(peerKey, "resolve_item", { ref: calendar })).toMatchObject({ isError: true });
  expect((await call(key, "resolve_item", { ref: "nonsense" })).isError).toBe(true);
}
