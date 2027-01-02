import "./setup";
import { describe, expect, it } from "vitest";

import { request, TEST_ORIGIN } from "../../../support/app";
import { api, cli, seedWorld } from "../../../support/teams-world";
import { ADDRESS } from "./change-address";
import { workspaceSession } from "./workspace-session";

const BRANDING = "/v1/workspace/branding";
const HEADERS = { "content-type": "application/json", origin: TEST_ORIGIN };

type Change = { path: string; bearer: string; headers?: Record<string, string> };

/** Sends one change from the console and returns the status. */
async function changeInConsole({ path, bearer, headers }: Change, body: unknown): Promise<number> {
  const response = await request(path.replace("/v1/", "/api/"), {
    method: "PATCH",
    headers: { ...HEADERS, ...headers },
    body: JSON.stringify(body),
    bearer,
  });
  return response.status;
}

/** Anyone signed in may read a control, and no answer is cached. */
async function checkReads(bearer: string): Promise<void> {
  for (const path of ["address", "branding", "availability?slug=cedar"]) {
    const anonymous = await request(`/api/workspace/${path}`);
    expect(anonymous.status).toBe(401);
    expect(anonymous.headers.get("cache-control")).toBe("private, no-store");
    const response = await request(`/api/workspace/${path}`, { bearer });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  }
}

describe("Workspace controls", () => {
  it("checks the session organization, origin and Admin role, independently of manager permission", async () => {
    const world = await seedWorld();
    const { session } = await workspaceSession(world);
    await checkReads(session("member"));
    const bearer = session("admin");
    const address = { currentSlug: `${world.suffix}-co`, slug: "cedar-field", confirm: true };
    for (const [path, body] of [
      [ADDRESS, address],
      [BRANDING, { publicHeader: false }],
    ] as const) {
      expect((await request(path)).status).toBe(401);
      expect((await api(world.ann, "GET", path)).data).toMatchObject({ canEdit: false });
      expect((await api(world.ann, "PATCH", path, body)).status).toBe(403);
      const refusals: Omit<Change, "path">[] = [
        { bearer: session("basic_member") },
        { bearer, headers: { origin: "https://other.example" } },
        { bearer, headers: { "x-console-org": "wrong" } },
      ];
      for (const refused of refusals) {
        expect(await changeInConsole({ path, ...refused }, body)).toBe(403);
      }
      expect(await changeInConsole({ path, bearer }, body)).toBe(200);
    }
    expect((await cli(world.ann, "workspace", "brand", "--header", "off")).code).toBe("forbidden");
    const words = ["workspace", "rename", "new-place", "--from", "cedar-field", "--yes"];
    expect((await cli(world.ann, ...words)).code).toBe("forbidden");
  });
});
