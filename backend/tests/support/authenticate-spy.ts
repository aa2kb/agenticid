/**
 * @/server/clerk with its session check counted. Use it with:
 * vi.mock("@/server/clerk", async (original) => (await import("./authenticate-spy")).countedClerk(await original()));
 */
import { vi } from "vitest";

import type * as clerk from "@/server/clerk";

/** The session check, as a spy that still does the real work. */
export const authenticate = vi.fn<typeof clerk.authenticate>();

/** The module with `authenticate` replaced by the spy. */
export function countedClerk(actual: typeof clerk): typeof clerk {
  authenticate.mockImplementation(actual.authenticate);
  return { ...actual, authenticate };
}
