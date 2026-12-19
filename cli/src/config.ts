/** The saved sign-in: ~/.config/agenticid/config.json, readable only by its owner. */
import { CliError, EXIT, type Io } from "./types";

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


/** Only a missing file may fall through. Never include untrusted file contents in errors. */
export async function folderProfile(io: Io, config: Config): Promise<string | undefined> {
  if (!io.folderFile) return;
  let name: unknown;
  try {
    const bytes = await io.folderFile();
    if (!bytes) return;
    const parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (Object.keys(parsed).length !== 1 || !Object.hasOwn(parsed, "profile")) throw Error();
    name = parsed.profile;
    if (typeof name !== "string" || !name.trim() || name !== name.trim()) throw Error();
  } catch {
    throw new CliError("invalid_folder", 'Expected a readable .agenticid file containing only {"profile":"name"}', EXIT.usage);
  }
  if (!Object.hasOwn(config.profiles, name) || !config.profiles[name]?.key) {
    throw new CliError("missing_profile", "No saved sign-in for .agenticid. Run agenticid login --profile <name>", EXIT.signIn);
  }
  return name;
}
