import { databaseOutput as output } from "../../../../../support/database-output";
import type { Stage } from "./stage";

/** What a client reads before it changes something: a table's and a field's `updatedAt`, a row's `version`. */
export const latest = {
  table: async ({ surface, world, orders }: Stage): Promise<number> =>
    output.table(await surface.table(world.ann, orders)).updatedAt,
  field: async ({ surface, world, orders }: Stage, key: string): Promise<number> =>
    output.field(await surface.field(world.ann, [...orders, key])).updatedAt,
  row: async ({ surface, world, orders }: Stage, row: string): Promise<number> =>
    output.row(await surface.row(world.ann, [...orders, row])).version,
};
