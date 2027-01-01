/** What a call works on. Tables and fields are named by their keys, rows by their ids. */
export type TableTarget = { databaseId: string; table: string };
export type FieldTarget = TableTarget & { field: string };
export type RowTarget = TableTarget & { row: string };
