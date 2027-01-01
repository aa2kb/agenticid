/**
 * What a log line may say about a failure: the error's name, and its code when it has one. Never the message: a database or mail
 * error repeats the values it was given, which can be someone's address or text.
 */
export function errorKind(error: unknown): string {
  if (!(error instanceof Error)) return typeof error;
  const source = error.cause instanceof Error ? error.cause : error;
  const code = "code" in source ? source.code : undefined;
  return typeof code === "string" || typeof code === "number"
    ? `${source.name} ${code}`
    : source.name;
}
