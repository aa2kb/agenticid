import "./setup";
import { describe, expect, it } from "vitest";

import { databaseOutput as output } from "../../../../support/database-output";
import { databasesCli } from "./databases-cli";
import { itemsDatabase } from "./items-database";

describe("the CLI on its own", () => {
  it("coerces --set by the key's type and rejects malformed input as a usage error", async () => {
    const { world, id } = await itemsDatabase("Typed", [
      { name: "n", type: "integer" },
      { name: "done", type: "checkbox" },
      { name: "label", type: "short_text" },
    ]);
    const added = await databasesCli(
      world.ann,
      `rows add ${id} items --set n__integer=12 --set done__checkbox=true --set label__text=007`,
      "--data",
      '{"label__text":"overridden"}',
    );
    const row = output.row(added);
    expect(row.data).toMatchObject({ n__integer: 12, done__checkbox: true, label__text: "007" });
    const emptied = await databasesCli(
      world.ann,
      `rows update ${id} items ${row.id} --set n__integer=null --version ${row.version}`,
    );
    expect(output.row(emptied).data.n__integer).toBeNull();
    const malformed: [line: string, ...more: string[]][] = [
      [`rows add ${id} items --data [1]`],
      [`rows add ${id} items --data`, "{not json"],
      [`rows add ${id} items --set justakey`],
      [`grants grant ${id} --role viewer`],
      [`grants grant ${id} --agent ${world.bob.id} --team ${world.allAgents} --role viewer`],
      [`tables create ${id} --key t --field just_a_name`],
      [`tables create ${id} --key t --field a:integer --fields-json []`],
    ];
    for (const words of malformed) {
      const refused = await databasesCli(world.ann, ...words);
      expect(refused, words.join(" ")).toMatchObject({ ok: false, exit: 1 });
    }
  });
});
