type Owner = { workspaceId: string; agentId: string };

const MONTH_DIGITS = 2;

/** Where the files of an agent's mail of one month are stored. */
export function mailPrefix({ workspaceId, agentId }: Owner, at: Date): string {
  const month = String(at.getUTCMonth() + 1).padStart(MONTH_DIGITS, "0");
  return `ws/${workspaceId}/mail/${agentId}/${at.getUTCFullYear()}/${month}`;
}
