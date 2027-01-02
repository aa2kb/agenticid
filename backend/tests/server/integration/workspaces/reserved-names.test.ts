import "./setup";
import { workspaceReservations } from "@schema";
import { describe, expect, it } from "vitest";
import { db } from "void/db";

import names from "@/lib/workspace/blocklist.json";
import { reservedSlug } from "@/lib/workspace/reserved-slug";
import { slugError } from "@/lib/workspace/slug-error";

import { request, TEST_ORIGIN } from "../../../support/app";
import { signIn, testEnv } from "../../../support/clerk";
import { api, cli, seedWorld } from "../../../support/teams-world";
import { changeAddress } from "./change-address";

/** Reserved names, names that imitate one, and labels already used in our DNS. */
const RESERVED = [
  "Admin",
  "api2",
  "ns3",
  "v12",
  "xn--evil",
  "G00GLE-pay",
  "a-genTic1d-help",
  "zone-only",
  "clkmail",
  "content",
];

describe("Workspace controls", () => {
  it("reserves the entire upstream list, extra names, impersonations and deployed DNS labels on all paths", async () => {
    const world = await seedWorld();
    expect(names.length).toBeGreaterThan(500);
    for (const name of names) expect(reservedSlug(name.toUpperCase())).toBe(true);
    await db.insert(workspaceReservations).values({ slug: "zone-only" });
    const person = signIn("controls@example.com", "Test", "Member");
    testEnv.WORKSPACE_CREATORS = "*";
    for (const slug of RESERVED) {
      const check = await cli(world.ann, "workspace", "check", slug);
      expect(check.data).toMatchObject({ available: false, reason: "That address is reserved" });
      expect(await changeAddress(world, `${world.suffix}-co`, slug)).toBe(400);
      const made = await request("/api/workspaces", {
        cookie: person.token,
        method: "POST",
        headers: { "content-type": "application/json", origin: TEST_ORIGIN },
        body: JSON.stringify({ name: "Company", slug }),
      });
      expect([400, 409]).toContain(made.status);
    }
    expect(slugError("orchard-labs")).toBeNull();
    expect(
      (await api(world.boss, "GET", "/v1/workspace/availability?slug=orchard-labs")).data,
    ).toEqual({ available: true, slug: "orchard-labs", reason: null });
  });
});
