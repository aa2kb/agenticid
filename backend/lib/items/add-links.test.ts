import { describe, expect, it } from "vitest";

import { APP_URL } from "@/lib/brand";

import { addLinks } from "./add-links";

const link = (ref: string): string => `${APP_URL}/items/${ref}`;

describe("addLinks", () => {
  it("links each item of a list to its own page and its place in the console", () => {
    expect(addLinks("/v1/agents", { agents: [{ id: "ag_1" }], next: null }, null)).toEqual({
      agents: [
        { id: "ag_1", url: link("agent/ag_1"), parent: { ref: null, url: `${APP_URL}/agents` } },
      ],
      next: null,
    });
  });

  it("reads the parent of a row from the address", () => {
    const answer = addLinks("/api/databases/db_1/tables/leads/rows/r_1", { row: { id: "r" } }, "");
    expect(answer).toEqual({
      row: {
        id: "r",
        url: link("row/db_1/leads/r"),
        parent: { ref: "table/db_1/leads", url: link("table/db_1/leads") },
      },
    });
  });

  it("puts mail without a thread in the inbox of the agent that asks", () => {
    const answer = addLinks("/v1/me/messages/m_1", { message: { id: "m_1" } }, "ag_1");
    expect(answer).toMatchObject({ message: { parent: { ref: "inbox/ag_1" } } });
  });

  it("keeps a link the answer already has", () => {
    const team = { id: "tm_1", url: "https://example.com", parent: "kept" };
    expect(addLinks("/v1/teams/tm_1", { team }, null)).toEqual({ team });
  });

  it("leaves other answers, other fields and items without an id as they are", () => {
    const answer = { agents: [{ name: "No id" }, null, "text"], team: { id: "tm_1" } };
    expect(addLinks("/v1/agents", answer, null)).toEqual(answer);
    expect(addLinks("/v1/elsewhere", answer, null)).toBe(answer);
  });
});
