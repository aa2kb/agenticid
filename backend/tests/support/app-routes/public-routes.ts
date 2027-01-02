import * as accessRequests from "../../../routes/api/access-requests";
import * as health from "../../../routes/api/health";
import * as rsvpRoute from "../../../routes/api/rsvp/[token]";
import * as git from "../../../routes/git/[...path]";
import * as installSh from "../../../routes/install.sh";
import * as llms from "../../../routes/llms.txt";
import * as mcp from "../../../routes/mcp";
import * as pricing from "../../../routes/pricing";
import * as signOut from "../../../routes/sign-out";
import * as signUp from "../../../routes/sign-up";
import * as agentApi from "../../../routes/v1/[...path]";
import { ANY_METHOD } from "./route";
import type { TestRoute } from "./route";

/** The agent API, MCP, Git and the paths that need no console session. */
export const publicRoutes: readonly TestRoute[] = [
  [["GET"], "/api/health", health.GET],
  [["GET"], "/llms.txt", llms.GET],
  [["GET"], "/install.sh", installSh.GET],
  [ANY_METHOD, "/v1/*", agentApi.GET],
  [["GET", "POST"], "/git/*", git.GET],
  [["GET", "POST", "DELETE"], "/mcp", mcp.POST],
  [["POST"], "/api/access-requests", accessRequests.POST],
  [["GET"], "/sign-out", signOut.GET],
  [["GET"], "/sign-up", signUp.GET],
  [["GET"], "/pricing", pricing.GET],
  [["GET"], "/api/rsvp/:token", rsvpRoute.GET],
  [["POST"], "/api/rsvp/:token", rsvpRoute.POST],
];
