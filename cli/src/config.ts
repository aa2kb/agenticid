/** The saved sign-in: ~/.config/agenticid/config.json, readable only by its owner. */
import type { Io } from "./types";

export const DEFAULT_API_URL = "https://app.agenticid.cloud";

export type Profile = { key?: string; apiUrl?: string };
export type Config = { profiles: Record<string, Profile> };

const file = (io: Io) => `${io.configDir}/config.json`;

export async function readConfig(io: Io): Promise<Config> {
  try {
    const parsed = JSON.parse(new TextDecoder().decode(await io.readFile(file(io)))) as Partial<Config>;
    return { profiles: parsed.profiles && typeof parsed.profiles === "object" ? parsed.profiles : {} };
  } catch {
    return { profiles: {} };
  }
}

/** Written by io.writeFile, which creates the folder as 0700 and the file as 0600. */
export async function writeConfig(io: Io, config: Config): Promise<void> {
  await io.writeFile(file(io), new TextEncoder().encode(`${JSON.stringify(config, null, 2)}\n`));
}
