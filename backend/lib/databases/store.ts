import { readOnly, refuseWrite, requireSelect } from "../cutover";
/**
 * Where the data of a database lives: one D1 database of its own per AgenticID database, created and queried through
 * Cloudflare's REST API with a dedicated D1-only token (a Worker binding cannot open a database created after the
 * deploy). The D1 UUID always comes from database_instances after the caller was authorized, never from a request,
 * and the token and the SQL stay on the server.
 *
 * Two implementations: the REST one (production) and an in-memory one for tests (backend/tests/support/memory-d1.ts), set with
 * useStore().
 */
import { notFound } from "../api/problem";
import { grantApplies, type Who } from "./access";
import { databaseGrants, databaseInstances, databases } from "@schema";
import { db } from "@/server/database";
import { and, asc, eq, gt, inArray } from "void/db";
import { env } from "void/env";

export type Statement = { sql: string; params?: (string | number | null)[] };
export type Row = Record<string, string | number | null>;

export interface DatabaseStore {
  /** Creates the D1 database with this name, or returns the one an earlier attempt created. */
  create(name: string): Promise<{ uuid: string; existed: boolean }>;
  /** The statements as ONE transaction (all or none). One result list of rows per statement. */
  batch(uuid: string, statements: Statement[]): Promise<Row[][]>;
  /** Size of the database file in bytes. */
  size(uuid: string): Promise<number>;
}

export class D1Error extends Error {
  constructor(
    message: string,
    /** A statement was refused by SQLite (a constraint, a missing table...), as opposed to Cloudflare being unreachable. */
    readonly kind: "sql" | "platform",
  ) {
    super(message);
  }
}

type Envelope<T> = { success: boolean; errors?: { code: number; message: string }[]; result: T };

/** The D1 database that holds the AgenticID app itself. The runtime token can reach it; this client never does. */
export const MAIN_D1_UUID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
/** Every D1 database this feature creates starts with this, so they can be told apart (and audited) in the account. */
export const D1_NAME_PREFIX = "agenticid-db-";

/**
 * `owns` answers whether a D1 UUID is one of ours: it is in database_instances. The REST client refuses every other
 * UUID, and the main database always, so a bug upstream cannot make it touch a database that is not a customer's.
 */
export function restStore(account: string, token: string, owns: (uuid: string) => Promise<boolean>, deadline?: AbortSignal): DatabaseStore {
  const guard = async (uuid: string) => {
    if (uuid.toLowerCase() === MAIN_D1_UUID || !(await owns(uuid))) throw new D1Error("Refused: that D1 database is not a database created by this feature", "platform");
  };
  const base = `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database`;
  const call = async <T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: Envelope<T> | null }> => {
    const response = await fetch(`${base}${path}`, { ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...(init.headers ?? {}) }, signal: deadline ?? AbortSignal.timeout(28_000) });
    const body = (await response.json().catch(() => null)) as Envelope<T> | null;
    return { status: response.status, body };
  };
  const problem = (action: string, status: number, body: Envelope<unknown> | null) => `Cloudflare D1 refused ${action} (${status}${body?.errors?.[0] ? ` ${body.errors[0].code}: ${body.errors[0].message}` : ""})`;
  const find = async (name: string) => {
    const found = await call<{ uuid: string; name: string }[]>(`?name=${encodeURIComponent(name)}`);
    return found.body?.success ? (found.body.result.find((d) => d.name === name) ?? null) : null;
  };
  return protectStore({
    async create(name) {
      if (!name.startsWith(D1_NAME_PREFIX)) throw new D1Error(`Refused: database names start with ${D1_NAME_PREFIX}`, "platform");
      const existing = await find(name);
      if (existing) return { uuid: existing.uuid, existed: true };
      const made = await call<{ uuid: string }>("", { method: "POST", body: JSON.stringify({ name }) });
      if (made.status < 300 && made.body?.success) return { uuid: made.body.result.uuid, existed: false };
      // A lost answer: the database may exist now.
      const raced = await find(name);
      if (raced) return { uuid: raced.uuid, existed: true };
      throw new D1Error(problem("creating the database", made.status, made.body), "platform");
    },
    async batch(uuid, statements) {
      await guard(uuid);
      const { status, body } = await call<{ results?: Row[]; success: boolean }[]>(`/${uuid}/query`, {
        method: "POST",
        body: JSON.stringify({ batch: statements.map((s) => ({ sql: s.sql, params: s.params ?? [] })) }),
      });
      if (status < 300 && body?.success) {
        if (body.result.some((r) => r.success === false)) throw new D1Error("Database statement failed", "sql");
        return body.result.map((r) => r.results ?? []);
      }
      // 400 with an SQLite message: the SQL was refused; anything else is the platform.
      throw new D1Error(problem("the query", status, body), status === 400 ? "sql" : "platform");
    },
    async size(uuid) {
      await guard(uuid);
      const { status, body } = await call<{ file_size?: number }>(`/${uuid}`);
      if (status >= 300 || !body?.success || typeof body.result.file_size !== "number") throw new D1Error(problem("the size request", status, body), "platform");
      return body.result.file_size;
    },
  });
}

let override: DatabaseStore | null = null;

/** Tests set the store; pass null to go back to the configured one. */
export const useStore = (store: DatabaseStore | null) => {
  override = store && protectStore(store);
};

export function databaseStore(): DatabaseStore | null {
  if (override) return override;
  if (env.D1_ACCOUNT_ID && env.D1_API_TOKEN) return restStore(env.D1_ACCOUNT_ID, env.D1_API_TOKEN, async (uuid) => {
    const [row] = await db.select({ id: databaseInstances.id }).from(databaseInstances).where(eq(databaseInstances.d1Uuid, uuid)).limit(1);
    return Boolean(row);
  });
  return null;
}

/** Resolve grants and D1 mappings together. Only the mapped, ready databases on this page can be queried. */
export async function navigationPage(who: Who, options: { databaseId?: string; cursor?: string; limit?: number }) {
  const limit = options.limit ?? 25;
  const granted = db.select({ id: databaseGrants.databaseId }).from(databaseGrants).where(and(eq(databaseGrants.workspaceId, who.workspaceId), grantApplies(who)));
  const rows = await db.select({ id: databases.id, status: databaseInstances.status, uuid: databaseInstances.d1Uuid })
    .from(databases)
    .innerJoin(databaseInstances, and(eq(databaseInstances.workspaceId, databases.workspaceId), eq(databaseInstances.databaseId, databases.id)))
    .where(and(eq(databases.workspaceId, who.workspaceId), eq(databases.status, "active"), inArray(databases.id, granted),
      options.databaseId ? eq(databases.id, options.databaseId) : undefined,
      options.cursor ? gt(databases.id, options.cursor) : undefined))
    .orderBy(asc(databases.id)).limit(limit + 1);
  if (options.databaseId && !rows.length) throw notFound();
  const page = rows.slice(0, limit);
  const allowed = new Set(page.flatMap((r) => r.status === "ready" && r.uuid ? [r.uuid] : []));
  // Each catalog lives in its own D1. Bound the whole page so one slow store cannot hold the others indefinitely.
  const store = override ?? (env.D1_ACCOUNT_ID && env.D1_API_TOKEN && allowed.size
    ? restStore(env.D1_ACCOUNT_ID, env.D1_API_TOKEN, async (uuid) => allowed.has(uuid), AbortSignal.timeout(3000))
    : null);
  const entries = await Promise.all(page.map(async ({ id, uuid, status }) => {
    const unavailable = { id, state: "unavailable" as const, tables: [], can: { open: false, retry: true } };
    if (!store || status !== "ready" || !uuid) return unavailable;
    try {
      const [result] = await store.batch(uuid, [{ sql: 'SELECT "key", "label" FROM "_ag_tables" WHERE "archived_at" IS NULL ORDER BY "position", "key"' }]);
      if (!result) return unavailable;
      const tables = result.map(({ key, label }) => {
        if (typeof key !== "string" || typeof label !== "string") throw new Error("Invalid table metadata");
        return { key, label };
      });
      return { id, state: "ready" as const, tables, can: { open: true, retry: false } };
    } catch {
      return unavailable;
    }
  }));
  return { databases: entries, next: rows.length > limit ? page[limit - 1]!.id : null };
}

/** Check the complete batch before handing any part of it to the REST client. */
export function protectStore(store: DatabaseStore): DatabaseStore {
  return {
    async create(name) {
      if (readOnly()) refuseWrite();
      return store.create(name);
    },
    async batch(uuid, statements) {
      const queries = statements.map(({sql, params}) => ({sql, params}));
      if (readOnly()) for (const q of queries) requireSelect(q.sql);
      return store.batch(uuid, queries);
    },
    size: uuid => store.size(uuid),
  };
}
