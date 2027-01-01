import type { Io } from "../types";

const CONFIG_FILE = "config.yaml";

/** Where the sign-ins are saved: ~/.agenticid/config.yaml. */
export function configPath(io: Io): string {
  return `${io.configDir}/${CONFIG_FILE}`;
}
