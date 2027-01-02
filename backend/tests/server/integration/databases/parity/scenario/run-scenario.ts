import { memoryD1 } from "../../../../../support/memory-d1";
import { installDatabases } from "../../../../../support/stores";
import { seedWorld } from "../../../../../support/teams-world";
import type { DatabasesSurface } from "../databases-surface";
import { closingSteps } from "./closing-steps";
import { commentSteps } from "./comment-steps";
import { commenterEditorSteps } from "./commenter-editor-steps";
import { everyoneSteps } from "./everyone-steps";
import { fieldChangeSteps } from "./field-change-steps";
import { fieldSteps } from "./field-steps";
import { openStage } from "./open-stage";
import { ownerSteps } from "./owner-steps";
import { peopleSteps } from "./people-steps";
import { recordSteps } from "./record-steps";
import { rowChangeSteps } from "./row-change-steps";
import { rowQuerySteps } from "./row-query-steps";
import { rowSteps } from "./row-steps";
import type { Stage, Step } from "./stage";
import { tableSteps } from "./table-steps";
import { viewerSteps } from "./viewer-steps";

async function sharingSteps(stage: Stage, row: string, comment: string): Promise<void> {
  const { id, orders } = stage;
  const sharing = await viewerSteps(stage, { row: [...orders, row], comment: [id, comment] });
  await commenterEditorSteps(stage, sharing);
  await ownerSteps(stage, sharing);
  await everyoneSteps(stage, await peopleSteps(stage));
}

/** One long scenario, written once and driven by whichever surface is passed in, in its own workspace and store. */
export async function runScenario(surface: DatabasesSurface): Promise<Step[]> {
  installDatabases(memoryD1());
  const world = await seedWorld();
  const trace: Step[] = [];
  const stage = await openStage({ surface, world, run: recordSteps(world.suffix, trace) });
  await tableSteps(stage);
  await fieldSteps(stage);
  const rows = await rowSteps(stage);
  await rowQuerySteps(stage);
  await rowChangeSteps(stage, rows);
  await fieldChangeSteps(stage);
  const comment = await commentSteps(stage, rows);
  await sharingSteps(stage, rows.first, comment);
  await closingSteps(stage);
  return trace;
}
