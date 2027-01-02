import "./setup";
import { describe, expect, it } from "vitest";

import { databaseOutput as output } from "../../../../support/database-output";
import { api, seedWorld } from "../../../../support/teams-world";
import { databasesCli } from "./databases-cli";
import { itemsDatabase, newDatabase } from "./items-database";

describe("the CLI on its own", () => {
  it("refuses a name with __ before it sends anything, in the server's words", async () => {
    const { ann } = await seedWorld();
    const database = await newDatabase(ann, "Local");
    await api(ann, "POST", `/v1/databases/${database}/tables`, { key: "orders" });
    const fieldsUrl = `/v1/databases/${database}/tables/orders/fields`;
    const add = `fields add ${database} orders --type email --name`;
    const sent = await databasesCli(ann, `${add} contact_email__email`);
    const served = await api(ann, "POST", fieldsUrl, {
      name: "contact_email__email",
      type: "email",
    });
    expect(sent).toMatchObject({ ok: false, code: "invalid_field", exit: 3 });
    expect(output.message(sent)).toBe(output.message(served));
    expect(output.message(sent)).toMatch(/give the bare name and the type separately/i);
    // Nothing was created.
    expect(output.fields(await api(ann, "GET", fieldsUrl))).toEqual([]);
    // The bare name and the type, given separately, work.
    const added = await databasesCli(ann, `${add} contact_email`);
    expect(output.field(added).key).toBe("contact_email__email");
  });

  it("follows the cursors with --all and keeps commas inside a filter", async () => {
    const { world, id, itemsUrl } = await itemsDatabase("Paged", [
      { name: "n", type: "integer" },
      { name: "kind", type: "short_text" },
    ]);
    for (let number = 1; number <= 7; number++) {
      const kind = number % 2 === 0 ? "even" : "odd, big";
      await api(world.ann, "POST", `${itemsUrl}/rows`, {
        data: { n__integer: number, kind__text: kind },
      });
    }
    const sorted = `rows list ${id} items --sort n__integer`;
    const all = await databasesCli(world.ann, `${sorted} --limit 3 --all`);
    expect(output.rows(all).rows.map((row) => row.data.n__integer)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(all.data).toMatchObject({ next: null, total: 7 });
    const odd = await databasesCli(world.ann, `${sorted} --filter`, "kind__text:eq:odd, big");
    expect(output.rows(odd).rows).toHaveLength(4);
    const some = await databasesCli(world.ann, `${sorted} --filter n__integer:in:2,4,9 -q even`);
    expect(output.rows(some).rows.map((row) => row.data.n__integer)).toEqual([2, 4]);
  });
});
