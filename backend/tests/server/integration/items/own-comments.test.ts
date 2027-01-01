/** Only its author changes a comment, while it exists and while they may still take part in the discussion. */
import "./setup";
import { expect, it } from "vitest";

import { api, seedWorld } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";
import { discussion, posted, say } from "./discussion";
import { createRow } from "./fixtures";
import { refusalIn } from "./refusal";

const MISSING = "404 not_found: Not found";

type Target = { id: string; ref?: string };

const editAs = async (who: Person, { id, ref }: Target): Promise<string> =>
  refusalIn(await api(who, "PATCH", `/v1/items/comments/${id}`, { body: "Changed", ref }));

const removeAs = async (who: Person, { id, ref }: Target): Promise<string> => {
  const query = ref === undefined ? "" : `?ref=${encodeURIComponent(ref)}`;
  return refusalIn(await api(who, "DELETE", `/v1/items/comments/${id}${query}`));
};

/** Ann's database row with Bob as a commenter. */
async function sharedRow(ann: Person, bob: Person): Promise<{ ref: string; grants: string }> {
  const { id, row } = await createRow(ann);
  const grants = `/v1/databases/${id}/grants`;
  const given = { subjectType: "agent", subjectId: bob.id, role: "commenter" };
  expect((await api(ann, "POST", grants, given)).ok).toBe(true);
  return { ref: `row/${id}/requests/${row}`, grants };
}

const commentBy = async (who: Person, ref: string): Promise<string> =>
  posted.parse((await say(who, ref, "Mine")).data).comment.id;

it("lets nobody else edit or remove it, not even the owner of the item", async () => {
  const { ann, bob } = await seedWorld();
  const { ref } = await sharedRow(ann, bob);
  const id = await commentBy(bob, ref);
  const onlyAuthor = (change: string): string =>
    `403 forbidden: Only the author can ${change} a comment`;
  expect(await editAs(ann, { id })).toBe(onlyAuthor("edit"));
  expect(await removeAs(ann, { id })).toBe(onlyAuthor("remove"));
  expect((await discussion(ann, ref)).comments).toMatchObject([{ body: "Mine", removed: false }]);
  expect(await editAs(bob, { id })).toBe("ok");
  expect(await removeAs(bob, { id })).toBe("ok");
});

it("refuses the author once they may only read the item", async () => {
  const { ann, bob } = await seedWorld();
  const { ref, grants } = await sharedRow(ann, bob);
  const id = await commentBy(bob, ref);
  const viewer = { subjectType: "agent", subjectId: bob.id, role: "viewer" };
  expect((await api(ann, "POST", grants, viewer)).ok).toBe(true);
  const readOnly = "403 forbidden: You can read this item but not comment on it";
  expect(await editAs(bob, { id })).toBe(readOnly);
  expect(await removeAs(bob, { id })).toBe(readOnly);
  expect((await discussion(ann, ref)).comments).toMatchObject([{ body: "Mine", removed: false }]);
});

it("no longer finds a removed comment, or one that never was", async () => {
  const { ann, bob } = await seedWorld();
  const { ref } = await sharedRow(ann, bob);
  const id = await commentBy(bob, ref);
  // A reply keeps the removed comment in the discussion.
  expect((await say(ann, ref, { body: "Reply", parentId: id })).ok).toBe(true);
  expect(await removeAs(bob, { id })).toBe("ok");
  for (const target of [
    { id },
    { id: "ic_missing" },
    { id: "ic_missing", ref },
    { id: "ic_missing", ref: "agent/ann" },
  ]) {
    expect(await editAs(bob, target)).toBe(MISSING);
    expect(await removeAs(bob, target)).toBe(MISSING);
  }
});
