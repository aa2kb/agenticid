/** The store refused, or could not answer. Its code, when it has one, is the status the store answered with. */
export class StorageError extends Error {
  override readonly name = "StorageError";
  readonly code: number | undefined;

  constructor(message: string, code?: number) {
    super(message);
    this.code = code;
  }
}
