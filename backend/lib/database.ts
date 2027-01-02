import { PgDatabase as Database } from "drizzle-orm/pg-core";
import { db as runtime } from "void/db";

import { readOnly } from "./cutover";
import { refuseWrite } from "./cutover/refuse-write";
import { selectOnlySession } from "./cutover/select-only-session";

/**
 * Keep Void's request-local session. During a pause expose only the read builders and
 * check the final SQL at Drizzle preparation, including raw SQL and SELECT fragments.
 * Use the unbound methods because Void binds some methods to the original database.
 * Never change the shared driver, or return it through $client, batch or transaction.
 */
export const db = new Proxy(runtime, {
  get(target, key): unknown {
    if (!readOnly()) return Reflect.get(target, key);
    if (key === "then" || typeof key === "symbol") return undefined;
    if (key !== "select" && key !== "selectDistinct" && key !== "execute") return refuseWrite();
    const session: unknown = Reflect.get(target, "session");
    const dialect: unknown = Reflect.get(target, "dialect");
    const reader = { session: selectOnlySession(session), dialect, resultKind: "async" };
    return Database.prototype[key].bind(reader);
  },
});
