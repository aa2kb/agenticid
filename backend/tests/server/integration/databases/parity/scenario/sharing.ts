import type { DatabaseItemPlace, TableItemPlace } from "../databases-surface";

/** What the sharing steps act on: a row, Ann's comment on it, and Ann's and Bob's grants. */
export type Sharing = {
  row: TableItemPlace;
  comment: DatabaseItemPlace;
  annGrant: DatabaseItemPlace;
  bobGrant: DatabaseItemPlace;
};
