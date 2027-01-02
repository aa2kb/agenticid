/**
 * Git over HTTPS (smart HTTP) at /git/<repo id>/<name>.git. Every request is checked against the token and against what
 * its owner may do at this moment, then streamed to Artifacts with a 60 second token minted here: the caller never sees
 * an Artifacts URL or token. A missing, unknown, expired or revoked token is 401; what the caller may not see is 404;
 * pushing without Write is 403.
 */
import { ApiProblemError } from "../api/problem";
import { logFailure } from "../log-failure";
import { authorizeGit } from "./authorize-git";
import { forwardGit } from "./forward-git";
import { gitCall } from "./git-call";
import { gitRefusal } from "./git-refusal";

const logFault = logFailure("A Git request failed", "error");

/** Answers one request of the `git` program. */
export async function gitResponse(request: Request): Promise<Response> {
  const call = gitCall(request);
  if (call instanceof Response) return call;
  try {
    return (await authorizeGit(call)) ?? (await forwardGit(request, call));
  } catch (error) {
    if (error instanceof ApiProblemError) {
      return gitRefusal.because({ status: error.status, message: error.message });
    }
    logFault(error);
    return gitRefusal.because({ status: 500, message: "something went wrong" });
  }
}
