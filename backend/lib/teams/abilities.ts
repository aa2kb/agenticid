import type { Standing } from "./standing";
import type { TeamRow } from "./team-row";

export type Abilities = {
  edit: boolean;
  invite: boolean;
  removeMembers: boolean;
  changeRoles: boolean;
  transfer: boolean;
  archive: boolean;
  restore: boolean;
  leave: boolean;
  viewActivity: boolean;
};

const mayLeave = (role: Standing["role"]): boolean => role === "member" || role === "manager";

/** What the caller may do in this team right now (an archived team allows only restore and reading). */
export function abilities(team: TeamRow, standing: Standing): Abilities {
  const custom = team.kind === "custom";
  const open = custom && team.status === "active";
  const lead = standing.admin || standing.role === "owner";
  const manage = lead || standing.role === "manager";
  const managed = open && manage;
  const led = open && lead;
  return {
    edit: managed,
    invite: managed,
    removeMembers: managed,
    changeRoles: led,
    transfer: led,
    archive: led,
    restore: custom && !open && lead,
    leave: open && mayLeave(standing.role),
    viewActivity: manage || standing.readAll,
  };
}
