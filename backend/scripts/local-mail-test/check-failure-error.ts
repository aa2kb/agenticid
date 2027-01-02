/** A check that failed: `message` is the report, and a failure of the Worker itself also says so. */
export class CheckFailureError extends Error {
  readonly isWorkerFailure: boolean;

  constructor(
    message: string,
    { isWorkerFailure, cause }: { isWorkerFailure: boolean; cause?: Error },
  ) {
    super(message, { cause });
    this.name = "CheckFailureError";
    this.isWorkerFailure = isWorkerFailure;
  }
}
