/** Only an explicit standalone "all" enables every workspace. Missing or invalid release settings fail closed. */
export function includesWorkspace(setting: string | undefined, workspaceId: string): boolean {
  if (!/^ws_[A-Za-z0-9_]+$/.test(workspaceId)) return false;
  return setting === "all" || setting === workspaceId;
}
