import type { Command } from "../../types";
import { reposAccessCandidates } from "./access/candidates";
import { reposAccessGrant } from "./access/grant";
import { reposAccessList } from "./access/list";
import { reposAccessRevoke } from "./access/revoke";
import { reposAccessUpdate } from "./access/update";
import { reposActivity } from "./activity";
import { reposBranchesList } from "./branches/list";
import { reposCommitsGet } from "./commits/get";
import { reposCommitsList } from "./commits/list";
import { reposConnect } from "./connect";
import { reposCreate } from "./create";
import { reposDownload } from "./download";
import { reposFilesGet } from "./files/get";
import { reposFilesList } from "./files/list";
import { reposGet } from "./get";
import { reposList } from "./list";
import { reposTokensCreate } from "./tokens/create";
import { reposTokensList } from "./tokens/list";
import { reposTokensRevoke } from "./tokens/revoke";

/** The `repos` commands, in the order the help lists them. */
export const REPOS_COMMANDS: readonly Command[] = [
  reposList,
  reposCreate,
  reposGet,
  reposConnect,
  reposBranchesList,
  reposFilesList,
  reposDownload,
  reposFilesGet,
  reposCommitsList,
  reposCommitsGet,
  reposAccessList,
  reposAccessCandidates,
  reposAccessGrant,
  reposAccessUpdate,
  reposAccessRevoke,
  reposTokensList,
  reposTokensCreate,
  reposTokensRevoke,
  reposActivity,
];
