type D1ErrorKind = "sql" | "platform";

/** A customer database could not answer. */
export class D1Error extends Error {
  override readonly name = "D1Error";
  /** A statement was refused by SQLite (a constraint, a missing table...), as opposed to Cloudflare being unreachable. */
  readonly kind: D1ErrorKind;

  constructor(message: string, kind: D1ErrorKind) {
    super(message);
    this.kind = kind;
  }
}
