import type { Surface } from "./surface";
import { viaApi } from "./via-api";
import { viaCli } from "./via-cli";

/** Both ways to use teams, so that one test runs through each. */
export const surfaces: readonly Surface[] = [viaApi, viaCli];
