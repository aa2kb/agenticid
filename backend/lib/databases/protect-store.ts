import { readOnly } from "../cutover";
import { refuseWrite } from "../cutover/refuse-write";
import { requireSelect } from "../cutover/require-select";
import type { DatabaseStore } from "./store";

/** Check the complete batch before handing any part of it to the REST client. */
export function protectStore(store: DatabaseStore): DatabaseStore {
  return {
    create: async (name) => {
      if (readOnly()) refuseWrite();
      return store.create(name);
    },
    batch: async (uuid, statements) => {
      const queries = statements.map(({ sql, params }) => ({ sql, params }));
      if (readOnly()) for (const { sql } of queries) requireSelect(sql);
      return store.batch(uuid, queries);
    },
    size: async (uuid) => store.size(uuid),
  };
}
