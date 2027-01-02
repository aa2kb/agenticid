import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { request } from "../../../support/app";

vi.mock("void/env", () => ({ env: {} }));

/** The installer lives once, at public/cli/install.sh (https://agenticid.cloud/cli/install.sh); its first address still answers with it. */
describe("CLI installer", () => {
  const file = readFileSync(join(import.meta.dirname, "../../../../public/cli/install.sh"), "utf8");

  it("is a checked POSIX sh installer that names its /cli address", () => {
    expect(file.startsWith("#!/bin/sh\n")).toBe(true);
    expect(file).toContain("curl -fsSL https://agenticid.cloud/cli/install.sh | sh");
    expect(file).toContain("checksum mismatch, nothing was installed");
  });

  it("serves the same file at the old /install.sh address on the apex", async () => {
    const answer = await request("/install.sh", { origin: "https://agenticid.cloud" });
    expect(answer.status).toBe(200);
    expect(answer.headers.get("content-type")).toContain("application/x-sh");
    expect(await answer.text()).toBe(file);
  });
});
