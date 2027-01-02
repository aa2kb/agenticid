import { SHELL_SCREENS } from "./shell-screens";
import type { ShellProps, ShellRequest } from "./shell-screens";

/** The props of the empty screen at `path`: one of a fixed address, or one of an agent, an item or a repository. */
export function shellProps(path: string, request: ShellRequest): ShellProps {
  const screen = SHELL_SCREENS.get(path);
  if (screen) return screen(request);
  const { console, agent, admin, param } = request;
  if (path.startsWith("/agents/")) {
    return { console, slug: param("slug"), agent: null, reports: [], keys: admin ? [] : null };
  }
  if (path.startsWith("/items/")) return { console, agent, itemRef: param("ref") ?? "" };
  if (path.startsWith("/repositories/")) return { console, repo: param("id") };
  return { console };
}
