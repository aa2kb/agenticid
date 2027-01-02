/** What a route module or a page loader exports, called with the request's context. */
type Handler = (context: never) => unknown;

/** The methods a handler answers on a path, as Void wires them from the file's place. */
export type TestRoute = readonly [methods: readonly string[], path: string, handler: Handler];

/** For a file that sends every method to one API. */
export const ANY_METHOD = ["GET", "POST", "PATCH", "PUT", "DELETE"];
