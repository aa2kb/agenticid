import { isRecord } from "@/lib/is-record";
import { jsonObject } from "@/lib/json-object";

import { DEFAULT_API_URL } from "./config/config";
import { readIfPresent } from "./read-if-present";
import type { Io } from "./types";

type LegacySignIn = { name: string; key: string; apiUrl: string };

/** The sign-ins that older versions saved in config.json; none when there is no such file. */
export async function legacySignIns(io: Io): Promise<LegacySignIn[]> {
  const text = io.legacyConfigFile ? await readIfPresent(io, io.legacyConfigFile) : null;
  const { profiles } = jsonObject(text ?? "");
  if (!isRecord(profiles)) return [];
  return Object.entries(profiles).flatMap(([name, saved]) => {
    const key = isRecord(saved) && typeof saved.key === "string" ? saved.key.trim() : "";
    if (!isRecord(saved) || !key) return [];
    const apiUrl =
      typeof saved.apiUrl === "string" ? saved.apiUrl.replace(/\/+$/u, "") : DEFAULT_API_URL;
    return [{ name, key, apiUrl }];
  });
}
