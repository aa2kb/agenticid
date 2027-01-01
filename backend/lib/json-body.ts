import { logger } from "void/log";

import { errorKind } from "./error-kind";

/** The JSON body of a request or an answer, or null when there is none or it is not JSON. */
export async function jsonBody(source: { json: () => Promise<unknown> }): Promise<unknown> {
  try {
    return await source.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) {
      logger.warn("A JSON body could not be read", { error: errorKind(error) });
    }
    return null;
  }
}
