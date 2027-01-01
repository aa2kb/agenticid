import { z } from "zod";

import { team } from "./mail-team";

const agent = z.object({ id: z.string(), key: z.string(), address: z.string() });
const peers = z.object({ ada: agent, bob: agent });
const visitor = z.object({ eve: agent });

/** Create known agents with credentials in two isolated workspaces. */
export const fixtures = {
  alpha: async (): Promise<z.infer<typeof peers>> =>
    peers.parse(await team("alpha", ["ada", "bob"])),
  beta: async (): Promise<z.infer<typeof visitor>> => visitor.parse(await team("beta", ["eve"])),
} as const;
