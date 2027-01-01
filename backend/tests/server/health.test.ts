import { describe, expect, it, vi } from "vitest";

import { toHealthResponse } from "@/server/health";

import { request } from "../support/app";

vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());

describe("GET /api/health", () => {
  it("reports ok when the database answers", async () => {
    const res = await request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", database: true });
  });

  it("maps a failed database check to degraded", () => {
    expect(toHealthResponse(false)).toEqual({ status: "degraded", database: false });
  });
});
