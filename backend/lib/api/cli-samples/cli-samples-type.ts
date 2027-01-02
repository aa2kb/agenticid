/** Operation key: `METHOD /v1/path`, upper-case method, the path as OpenAPI writes it. */
export type OperationKey = `${"GET" | "POST" | "PUT" | "PATCH" | "DELETE"} /${string}`;

/** One or more command lines that do what each operation does (several lines when a task takes more than one step). */
export type CliSamples = Record<OperationKey, string[]>;
