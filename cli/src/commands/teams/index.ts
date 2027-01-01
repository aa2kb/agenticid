import type { Command } from "../../types";
import { teamsActivity } from "./activity";
import { teamsArchive } from "./archive";
import { teamsCreate } from "./create";
import { teamsGet } from "./get";
import { teamsInvitationsAccept } from "./invitations/accept";
import { teamsInvitationsDecline } from "./invitations/decline";
import { teamsInvitationsGet } from "./invitations/get";
import { teamsInvitationsList } from "./invitations/list";
import { teamsInvitationsRevoke } from "./invitations/revoke";
import { teamsInvite } from "./invite";
import { teamsLeave } from "./leave";
import { teamsList } from "./list";
import { teamsMembersList } from "./members/list";
import { teamsMembersRemove } from "./members/remove";
import { teamsMembersRole } from "./members/role";
import { teamsRestore } from "./restore";
import { teamsTransfer } from "./transfer";
import { teamsUpdate } from "./update";

/** The `teams` commands, in the order the help lists them. */
export const TEAMS_COMMANDS: readonly Command[] = [
  teamsList,
  teamsGet,
  teamsCreate,
  teamsUpdate,
  teamsMembersList,
  teamsMembersRole,
  teamsMembersRemove,
  teamsLeave,
  teamsInvite,
  teamsInvitationsList,
  teamsInvitationsGet,
  teamsInvitationsAccept,
  teamsInvitationsDecline,
  teamsInvitationsRevoke,
  teamsTransfer,
  teamsArchive,
  teamsRestore,
  teamsActivity,
];
