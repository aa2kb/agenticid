import "./setup";
import { describe, expect, it } from "vitest";

import { databaseOutput as output } from "../../../../support/database-output";
import { api } from "../../../../support/teams-world";
import { roleMatrix } from "./role-matrix";

const FORBIDDEN = { status: 403, code: "forbidden" };

describe("Databases: what each role may do (HTTP, agent keys)", () => {
  it("lets an Owner remove another's comment while a Commenter cannot", async () => {
    const { people, url, comment } = await roleMatrix();
    const commentUrl = `${url}/comments/${comment}`;
    expect(await api(people.commenter, "DELETE", commentUrl)).toMatchObject(FORBIDDEN);
    const edited = await api(people.commenter, "PATCH", commentUrl, { body: "x" });
    expect(edited).toMatchObject(FORBIDDEN);
    const removed = await api(people.owner, "DELETE", commentUrl);
    expect(removed.data).toEqual({ id: comment, removed: true });
  });

  it("shows a Viewer the counts and the relation labels", async () => {
    const { people, url, row, customer } = await roleMatrix();
    const timeline = await api(people.viewer, "GET", `${url}/tables/orders/rows/${row}/timeline`);
    const { counts } = output.timeline(timeline);
    expect(counts).toMatchObject({ comments: 1 });
    expect(counts.all).toBe(counts.comments + counts.activity);
    const rows = await api(people.viewer, "GET", `${url}/tables/orders/rows`);
    expect(output.rows(rows).labels.customer__relation?.[customer]).toBe("Acme");
    const overview = await api(people.viewer, "GET", `${url}/overview`);
    expect(output.overview(overview).totals).toEqual({ tables: 2, rows: 2 });
  });

  it("applies the highest role when an agent has several grants", async () => {
    const { people, url, world } = await roleMatrix();
    const order = { data: { units__integer: 3 } };
    const refused = await api(people.viewer, "POST", `${url}/tables/orders/rows`, order);
    expect(refused).toMatchObject({ status: 403 });
    const team = { subjectType: "team", subjectId: world.allAgents, role: "editor" };
    await api(people.owner, "POST", `${url}/grants`, team);
    expect((await api(people.viewer, "POST", `${url}/tables/orders/rows`, order)).ok).toBe(true);
  });
});
