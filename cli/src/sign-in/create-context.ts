import { sendRequest } from "../api/send-request";
import { canTarget } from "../can-target";
import { DEFAULT_API_URL } from "../config/config";
import { readConfig } from "../config/read-config";
import type { CommandLine } from "../run/read-command-line";
import type { Context, Io } from "../types";
import { VERSION } from "../version";
import { chooseKey } from "./choose-key";
import type { ChosenKey } from "./choose-key";
import { choosePlace } from "./choose-place";
import { notSignedIn } from "./not-signed-in";
import { readApiUrl } from "./read-api-url";

function readTarget({ command, parsed }: CommandLine): string | undefined {
  const { agent } = parsed.flags;
  return canTarget(command.path) && typeof agent === "string" ? agent : undefined;
}

function readGivenUrl({ parsed }: CommandLine, { env }: Io): string | undefined {
  const given = parsed.flags["api-url"];
  return typeof given === "string" ? given : env.AGENTICID_API_URL;
}

/** The key in the environment, which goes before every saved one. */
function readGivenKey({ env }: Io): ChosenKey | undefined {
  const key = env.AGENTICID_API_KEY?.trim() ?? "";
  return key === "" ? undefined : { key, keySource: "env", agent: null };
}

/** Gathers what a command works with: the workspace, the key and the server, and a way to call the API. */
export async function createContext(io: Io, line: CommandLine): Promise<Omit<Context, "commands">> {
  const config = await readConfig(io);
  const place = await choosePlace(line, io, config);
  const saved = config.workspaces[place.workspace];
  const chosen = readGivenKey(io) ?? chooseKey(line, place, saved);
  const apiUrl = readApiUrl(readGivenUrl(line, io) ?? saved?.api_url ?? DEFAULT_API_URL);
  if (line.command.auth === true && chosen.key === null) throw notSignedIn();
  const connection = { io, apiUrl, key: chosen.key, version: VERSION, target: readTarget(line) };
  return {
    io,
    parsed: line.parsed,
    json: line.parsed.flags.json === true || !io.tty,
    workspace: place.workspace,
    chosenAgent: place.agent ?? null,
    apiUrl,
    ...chosen,
    version: VERSION,
    send: async (request) => sendRequest(connection, request),
  };
}
