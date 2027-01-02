import "./setup";
import { describe, expect, it } from "vitest";

import { toHealthResponse } from "@/server/health";

import { request } from "../../../support/app";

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
