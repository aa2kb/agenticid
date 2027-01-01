import type { PlanningSurface } from "./surface";
import { viaApi } from "./via-api";
import { viaCli } from "./via-cli";

/** Both ways to use Calendar and Tasks, so that one test runs through each. */
export const planningSurfaces: readonly PlanningSurface[] = [viaApi, viaCli];
