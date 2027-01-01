import { logger } from "void/log";

import { errorKind } from "../error-kind";
import { localInstance } from "./local-instance";
import type { IndexSpec } from "./types";

/** Until Cloudflare's first sync of an index has completed, the built-in matcher answers for its source; it learns the source here (cheap when nothing changed). */
export async function prepareLocalIndex(spec: IndexSpec): Promise<void> {
  try {
    await localInstance().ensure(spec);
  } catch (error) {
    logger.error("The built-in matcher could not learn an index that Cloudflare still syncs", {
      error: errorKind(error),
    });
  }
}
