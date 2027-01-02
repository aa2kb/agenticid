import { parse } from "yaml";

import { isRecord } from "@/lib/is-record";

import { CliError, EXIT } from "../types";
import type { Io } from "../types";

/** What a `.agenticid` file in the current folder selects. It never holds a key or a server address. */
export type FolderSelection = { workspace: string | undefined; agent: string | undefined };

function isName(value: unknown): value is string {
  return typeof value === "string" && value !== "" && value === value.trim();
}

/** Reads the names in the file, or undefined when it holds anything else. "profile" is the older name of "workspace". */
function readNames(value: unknown): FolderSelection | undefined {
  if (!isRecord(value)) return undefined;
  const { workspace, profile, agent, ...others } = value;
  const given = [workspace, profile, agent].filter((name) => name !== undefined);
  const isClear = workspace === undefined || profile === undefined;
  const isKnown = Object.keys(others).length === 0 && given.length > 0;
  if (!isClear || !isKnown || !given.every((name) => isName(name))) return undefined;
  return {
    workspace: [workspace, profile].find((name) => isName(name)),
    agent: isName(agent) ? agent : undefined,
  };
}

function parseNames(bytes: Uint8Array): FolderSelection | undefined {
  return readNames(parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
}

const NOT_READABLE =
  'Expected a readable .agenticid file with only workspace and/or agent, like {"workspace":"acme","agent":"ag_123"}';

/**
 * Reads the workspace and agent the current folder selects. Only a missing file counts as none (or a folder of that
 * name, like ~/.agenticid itself). The error never shows what the file holds.
 */
export async function readFolder(io: Io): Promise<FolderSelection | undefined> {
  const broken = new CliError("invalid_folder", NOT_READABLE, { exit: EXIT.usage });
  try {
    const bytes = await io.folderFile?.();
    if (!bytes) return undefined;
    const names = parseNames(bytes);
    if (names) return names;
  } catch {
    throw broken;
  }
  throw broken;
}
