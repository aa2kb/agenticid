import { gitRefusal } from "./git-refusal";
import { gitService } from "./git-service";
import type { GitService } from "./git-service";
import { tokenFrom } from "./token-from";

export type GitCall = { repoId: string; endpoint: string; service: GitService; secret: string };

const PATH =
  /^\/git\/(rp_[A-Za-z0-9]+)\/[^/]+\.git\/(info\/refs|git-upload-pack|git-receive-pack)$/;

/** What a request to /git/… asks for, or the refusal of one that is not Git's smart HTTP protocol or has no token. */
export function gitCall(request: Request): GitCall | Response {
  const url = new URL(request.url);
  const [, repoId, endpoint] = PATH.exec(url.pathname) ?? [];
  if (repoId === undefined || endpoint === undefined) return gitRefusal.notFound();
  const advertisement = endpoint === "info/refs";
  const service = gitService(advertisement ? url.searchParams.get("service") : endpoint);
  if (!service) {
    return gitRefusal.because({ status: 403, message: "use Git's smart HTTP protocol" });
  }
  const allow = advertisement ? "GET" : "POST";
  if (request.method !== allow) {
    return gitRefusal.because({ status: 405, message: "method not allowed", headers: { allow } });
  }
  const secret = tokenFrom(request.headers.get("authorization"));
  return secret === null ? gitRefusal.unauthorized() : { repoId, endpoint, service, secret };
}
