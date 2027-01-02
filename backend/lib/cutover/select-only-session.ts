import { requireSelect } from "./require-select";

/** A database session that checks each statement before the driver prepares it. */
export function selectOnlySession(session: unknown): object {
  if (typeof session !== "object" || session === null) throw new Error("No database session");
  return new Proxy(session, {
    get(driver, method): unknown {
      const value: unknown = Reflect.get(driver, method);
      if (method !== "prepareQuery" && method !== "prepareOneTimeQuery") return value;
      if (typeof value !== "function") return value;
      return (query: { sql: string }, ...args: unknown[]): unknown => {
        requireSelect(query.sql);
        return Reflect.apply(value, driver, [query, ...args]);
      };
    },
  });
}
