/** The schema every database's own D1 starts with: the catalog of tables and fields, and the shared record history. */
import type { Statement } from "./store";

export const INSTALL: Statement[] = [
  {
    sql: `CREATE TABLE IF NOT EXISTS "_ag_meta" ("id" INTEGER PRIMARY KEY CHECK ("id" = 1), "version" INTEGER NOT NULL)`,
  },
  { sql: `INSERT OR IGNORE INTO "_ag_meta" ("id", "version") VALUES (1, 1)` },
  {
    sql: `CREATE TABLE IF NOT EXISTS "_ag_tables" ("key" TEXT PRIMARY KEY NOT NULL, "label" TEXT NOT NULL, "position" INTEGER NOT NULL, "archived_at" INTEGER, "created_at" INTEGER NOT NULL, "updated_at" INTEGER NOT NULL)`,
  },
  {
    sql: `CREATE TABLE IF NOT EXISTS "_ag_fields" ("id" TEXT PRIMARY KEY NOT NULL, "table_key" TEXT NOT NULL REFERENCES "_ag_tables" ("key"), "name" TEXT NOT NULL, "type" TEXT NOT NULL, "label" TEXT NOT NULL, "required" INTEGER NOT NULL DEFAULT 0, "default_json" TEXT, "settings_json" TEXT NOT NULL DEFAULT '{}', "position" INTEGER NOT NULL, "archived_at" INTEGER, "created_at" INTEGER NOT NULL, "updated_at" INTEGER NOT NULL, UNIQUE ("table_key", "name"))`,
  },
  {
    sql: `CREATE TABLE IF NOT EXISTS "record_refs" ("id" TEXT PRIMARY KEY NOT NULL, "table_key" TEXT NOT NULL, "row_id" TEXT NOT NULL, "created_at" INTEGER NOT NULL, UNIQUE ("table_key", "row_id"))`,
  },
  {
    sql: `CREATE TABLE IF NOT EXISTS "record_timeline" ("id" TEXT PRIMARY KEY NOT NULL, "record_ref_id" TEXT NOT NULL REFERENCES "record_refs" ("id"), "kind" TEXT NOT NULL CHECK ("kind" IN ('comment', 'activity')), "action" TEXT NOT NULL, "actor_type" TEXT NOT NULL, "actor_id" TEXT NOT NULL, "body" TEXT NOT NULL DEFAULT '', "changes_json" TEXT NOT NULL DEFAULT '[]', "created_at" INTEGER NOT NULL, "edited_at" INTEGER, "removed_at" INTEGER, "removed_by" TEXT)`,
  },
  {
    sql: `CREATE INDEX IF NOT EXISTS "record_timeline_by_record" ON "record_timeline" ("record_ref_id", "created_at", "id")`,
  },
  // Activity is written by the service and never changes; a comment keeps its author and time; nothing is deleted.
  {
    sql: `CREATE TRIGGER IF NOT EXISTS "record_timeline_activity_final" BEFORE UPDATE ON "record_timeline" WHEN OLD."kind" = 'activity' BEGIN SELECT RAISE(ABORT, 'activity is immutable'); END`,
  },
  {
    sql: `CREATE TRIGGER IF NOT EXISTS "record_timeline_comment_final" BEFORE UPDATE OF "record_ref_id", "kind", "actor_type", "actor_id", "created_at", "action" ON "record_timeline" BEGIN SELECT RAISE(ABORT, 'a comment keeps its author, record and time'); END`,
  },
  {
    sql: `CREATE TRIGGER IF NOT EXISTS "record_timeline_keep" BEFORE DELETE ON "record_timeline" BEGIN SELECT RAISE(ABORT, 'the timeline is never deleted'); END`,
  },
  {
    sql: `CREATE TRIGGER IF NOT EXISTS "record_refs_keep" BEFORE DELETE ON "record_refs" BEGIN SELECT RAISE(ABORT, 'record references are never deleted'); END`,
  },
];
