import type { World } from "../../../../../support/teams-world";
import type { DatabaseOutcome, DatabasesSurface, TablePlace } from "../databases-surface";

/** One recorded step: its name and what came of it. */
export type Step = DatabaseOutcome & { step: string };

/** Runs a step, records it and checks the code it was written to produce (none: success). */
export type RunStep = (
  step: string,
  pending: Promise<DatabaseOutcome>,
  code?: string | null,
) => Promise<DatabaseOutcome>;

/** What every part of the scenario works with: one interface, a fresh workspace and Ann's database in it. */
export type Stage = {
  surface: DatabasesSurface;
  world: World;
  run: RunStep;
  /** Ann's team, which Bob is in. */
  crew: string;
  /** The database. */
  id: string;
  /** Its two tables. */
  customers: TablePlace;
  orders: TablePlace;
};
