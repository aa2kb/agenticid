import { expect, it, vi } from "vitest";

import type { AuditRow } from "./distinct-ids";
import { namesFor } from "./names-for";

const rowNames = vi.hoisted(() => vi.fn());
vi.mock("./row-names", () => ({ rowNames }));
vi.mock("@/server/database", () => ({ db: {} }));

it("looks up both agents when one agent acts on another", async () => {
  rowNames.mockResolvedValue({ agents: new Map([["ag_target", "Mail"]]), others: new Map() });
  const row = {
    actorId: "ag_manager",
    actorType: "agent",
    targetId: "ag_target",
    targetType: "agent",
  } as AuditRow;
  const names = await namesFor("ws_one", [row, row]);
  expect(names.get("ag_target")).toBe("Mail");
  expect(rowNames).toHaveBeenCalledExactlyOnceWith("ws_one", {
    agents: ["ag_manager", "ag_target"],
    messages: [],
    people: [],
  });
});
