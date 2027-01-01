import type { Positional } from "../types";

/** The database a command works on. */
export const DATABASE_ARGUMENT: Positional = {
  name: "database",
  description: "Database id (dbs_…, see `databases list`)",
  required: true,
};

/** The table a command works on. */
export const TABLE_ARGUMENT: Positional = {
  name: "table",
  description: "Table key, like `orders`",
  required: true,
};

/** The field a command works on. */
export const FIELD_ARGUMENT: Positional = {
  name: "field",
  description: "Full field key, like `contact_email__email`",
  required: true,
};

/** The row a command works on. */
export const ROW_ARGUMENT: Positional = {
  name: "row",
  description: "Row id (rec_…, see `databases rows list`)",
  required: true,
};
