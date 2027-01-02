import { customType } from "drizzle-orm/pg-core";

/** Keep the public millisecond contract, including cursors and search source timestamps. */
export const epoch = customType<{ data: Date; driverData: string }>({
  dataType: () => "bigint",
  toDriver: (value) => String(value.getTime()),
  fromDriver: (value) => new Date(Number(value)),
});
