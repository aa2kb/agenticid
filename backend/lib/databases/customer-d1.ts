import { readOnly, refuseWrite, requireSelect } from "../cutover";
import { base32, uuidBytes } from "../drive/names";
import { jsonBody } from "../json-body";
/** Customer SQL is sent only to an owned D1 database. No application driver is imported here. */
export type Statement = { sql: string; params?: (string | number | null)[] | undefined };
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
  /** A statement was refused by SQLite (a constraint, a missing table...), as opposed to Cloudflare being unreachable. */
  readonly kind: "sql" | "platform";

  constructor(message: string, kind: "sql" | "platform") {
    super(message);
    this.kind = kind;
  }
}

type Envelope<T> = { success: boolean; errors?: { code: number; message: string }[]; result: T };

export const D1_NAME_PREFIX = "agenticid-db-";
const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

export const physicalD1Name = (instanceUuid: string): string =>
  D1_NAME_PREFIX + base32(uuidBytes(instanceUuid));

/** Only accept a mapping consistent with the immutable instance id used at provisioning. */
export function isCustomerInstance(row: { instanceUuid: string; physicalName: string }): boolean {
  return UUID.test(row.instanceUuid) && row.physicalName === physicalD1Name(row.instanceUuid);
}

/** The caller supplies the authorized database_instances mappings for this operation. */
export function restStore(
  account: string,
  token: string,
  owns: (uuid: string) => Promise<boolean> | boolean,
  deadline?: AbortSignal,
): DatabaseStore {
  const guard = async (uuid: string): Promise<void> => {
    if (!UUID.test(uuid) || !(await owns(uuid))) {
      throw new D1Error(
        "Refused: that D1 database is not a database created by this feature",
        "platform",
      );
    }
  };
  const base = `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database`;
  const call = async <T>(
    path: string,
    init: RequestInit = {},
  ): Promise<{ status: number; body: Envelope<T> | null }> => {
    const response = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        ...init.headers,
      },
      signal: deadline ?? AbortSignal.timeout(28_000),
    });
    const body = (await jsonBody(response)) as Envelope<T> | null;
    return { status: response.status, body };
  };
  const problem = (action: string, status: number, body: Envelope<unknown> | null): string =>
    `Cloudflare D1 refused ${action} (${status}${body?.errors?.[0] ? ` ${body.errors[0].code}: ${body.errors[0].message}` : ""})`;
  const find = async (name: string): Promise<{ uuid: string; name: string } | null> => {
    const found = await call<{ uuid: string; name: string }[]>(`?name=${encodeURIComponent(name)}`);
    return found.body?.success ? (found.body.result.find((d) => d.name === name) ?? null) : null;
  };
  return protectStore({
    async create(name) {
      if (
        !name.startsWith(D1_NAME_PREFIX) ||
        !/^[a-z2-7]{26}$/.test(name.slice(D1_NAME_PREFIX.length))
      ) {
        throw new D1Error(`Refused: database names start with ${D1_NAME_PREFIX}`, "platform");
      }
      const existing = await find(name);
      if (existing) return { uuid: existing.uuid, existed: true };
      const made = await call<{ uuid: string }>("", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      if (made.status < 300 && made.body?.success) {
        return { uuid: made.body.result.uuid, existed: false };
      }
      // A lost answer: the database may exist now.
      const raced = await find(name);
      if (raced) return { uuid: raced.uuid, existed: true };
      throw new D1Error(problem("creating the database", made.status, made.body), "platform");
    },
    async batch(uuid, statements) {
      await guard(uuid);
      const { status, body } = await call<{ results?: Row[]; success: boolean }[]>(
        `/${uuid}/query`,
        {
          method: "POST",
          body: JSON.stringify({
            batch: statements.map((s) => ({ sql: s.sql, params: s.params ?? [] })),
          }),
        },
      );
      if (status < 300 && body?.success) {
        if (body.result.some((r) => r.success === false)) {
          throw new D1Error("Database statement failed", "sql");
        }
        return body.result.map((r) => r.results ?? []);
      }
      // 400 with an SQLite message: the SQL was refused; anything else is the platform.
      throw new D1Error(problem("the query", status, body), status === 400 ? "sql" : "platform");
    },
    async size(uuid) {
      await guard(uuid);
      const { status, body } = await call<{ file_size?: number }>(`/${uuid}`);
      if (status >= 300 || !body?.success || typeof body.result.file_size !== "number") {
        throw new D1Error(problem("the size request", status, body), "platform");
      }
      return body.result.file_size;
    },
  });
}

/** Check the complete batch before handing any part of it to the REST client. */
export function protectStore(store: DatabaseStore): DatabaseStore {
  return {
    async create(name) {
      if (readOnly()) refuseWrite();
      return store.create(name);
    },
    async batch(uuid, statements) {
      const queries = statements.map(({ sql, params }) => ({ sql, params }));
      if (readOnly()) for (const q of queries) requireSelect(q.sql);
      return store.batch(uuid, queries);
    },
    size: (uuid) => store.size(uuid),
  };
}
