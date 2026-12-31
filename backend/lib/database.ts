import { BaseSQLiteDatabase as Database } from "drizzle-orm/sqlite-core";
import { db as runtime } from "void/db";
import { readOnly, refuseWrite, requireSelect } from "./cutover";

/**
 * Keep Void's request-local session. During a pause expose only the read builders and
 * check the final SQL at Drizzle preparation, including raw SQL and SELECT fragments.
 * Use the unbound methods because Void binds some methods to the original database.
 * Never change the shared driver, or return it through $client, batch or transaction.
 */
export const db = new Proxy(runtime, {
  get(target, key) {
    if (!readOnly()) return Reflect.get(target, key);
    if (key === "then" || typeof key === "symbol") return undefined;
    if (key !== "select" && key !== "selectDistinct" && key !== "all") return refuseWrite();
    const session = new Proxy(Reflect.get(target, "session") as object, {
      get(driver, method) {
        const value = Reflect.get(driver, method);
        if (method !== "prepareQuery" && method !== "prepareOneTimeQuery") return value;
        return (query: { sql: string }, ...args: unknown[]) => {
          requireSelect(query.sql);
          return Reflect.apply(value, driver, [query, ...args]);
        };
      },
    });
    const reader = { session, dialect: Reflect.get(target, "dialect"), resultKind: "async" };
    return Database.prototype[key].bind(reader);
  },
});
