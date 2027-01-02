import type { MemberSession } from "../agents/create-console-agent";
import { consoleAgent } from "./console-agent";
import { mintKey } from "./mint-key";
import type { IssuedKey, KeyOptions } from "./mint-key";

/** A workspace admin issues a key of an agent from the console. */
export async function issueConsoleKey(
  session: MemberSession,
  slug: string,
  options: KeyOptions = {},
): Promise<IssuedKey> {
  const { author, agent } = await consoleAgent(session, slug);
  return mintKey(author, agent, options);
}
