/** Every kind of item: open for who may see it, and the one 404 for who may not and for an item that does not exist. */
import "./setup";
import { expect, it } from "vitest";

import { ITEM_KIND_LIST } from "@/lib/items/item-kinds";

import { api, seedWorld } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";
import { seedMessage } from "../teams/seed-message";
import { createdId, createEvent, createFile, createRow, createTask } from "./fixtures";
import { refusalIn } from "./refusal";

const MISSING = "404 not_found: Not found";

/** What the asker gets for each ref, by ref. */
async function opened(who: Person, refs: readonly string[]): Promise<Record<string, string>> {
  const answers: Record<string, string> = {};
  for (const ref of refs) {
    const answer = await api(who, "GET", `/v1/items/resolve?ref=${encodeURIComponent(ref)}`);
    answers[ref] = refusalIn(answer);
  }
  return answers;
}

const allOf = (refs: readonly string[], answer: string): Record<string, string> =>
  Object.fromEntries(refs.map((ref) => [ref, answer]));

it("hides the private items of an agent from the others", async () => {
  const world = await seedWorld();
  const { ann, cy } = world;
  await seedMessage(world);
  const { list, task } = await createTask(ann);
  const { id: database, row } = await createRow(ann);
  const { drive, folder, file } = await createFile(ann, "Plans");
  const refs = [
    `list/${list}`,
    `task/${task}`,
    `database/${database}`,
    `table/${database}/requests`,
    `row/${database}/requests/${row}`,
    `drive/${drive}`,
    `folder/${folder}`,
    `file/${file}`,
    `calendar/${ann.id}`,
    `event/${await createEvent(ann)}`,
    `inbox/${ann.id}`,
    `thread/msg_${world.suffix}`,
    `message/msg_${world.suffix}`,
  ];
  expect(await opened(ann, refs)).toEqual(allOf(refs, "ok"));
  expect(await opened(cy, refs)).toEqual(allOf(refs, MISSING));
});

it("gives the same answer for an item of any kind that does not exist", async () => {
  const { ann } = await seedWorld();
  const { id: database } = await createRow(ann);
  const ids: Partial<Record<string, string>> = {
    table: `${database}/missing`,
    row: `${database}/requests/missing`,
  };
  const refs = ITEM_KIND_LIST.map((kind) => `${kind}/${ids[kind] ?? "missing"}`);
  refs.push(`row/${database}/missing/missing`);
  expect(await opened(ann, refs)).toEqual(allOf(refs, MISSING));
});

it("opens a file only as a file and a folder only as a folder", async () => {
  const { ann } = await seedWorld();
  const { folder, file } = await createFile(ann, "Plans");
  const swapped = [`folder/${file}`, `file/${folder}`];
  expect(await opened(ann, swapped)).toEqual(allOf(swapped, MISSING));
});

it("opens every agent's calendar for an admin, and an event for its guests", async () => {
  const { ann, bob, boss, suffix } = await seedWorld();
  const made = await api(ann, "POST", "/v1/calendar/events", {
    title: "Review",
    start: "2026-12-14T09:00:00Z",
    end: "2026-12-14T09:30:00Z",
    guests: [`bob.${suffix}-co@mail.agenticid.cloud`],
  });
  const event = `event/${createdId(made.data, "event")}`;
  const calendar = `calendar/${ann.slug}`;
  expect(await opened(boss, [calendar, event])).toEqual({ [calendar]: "ok", [event]: "ok" });
  expect(await opened(bob, [calendar, event])).toEqual({ [calendar]: MISSING, [event]: "ok" });
});
