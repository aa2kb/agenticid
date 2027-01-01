import { repos } from "@schema";
import { eq } from "void/db";
import { logger } from "void/log";

import { db } from "@/server/database";

import type { GitCall } from "./git-call";
import { gitRefusal } from "./git-refusal";
import { upstream } from "./upstream";

const FORWARDED = ["accept", "content-type", "content-encoding", "git-protocol", "user-agent"];

function forwardedHeaders(request: Request, plaintext: string): Headers {
  const headers = new Headers({ authorization: `Bearer ${plaintext}` });
  for (const name of FORWARDED) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  return headers;
}

async function refuseForStorage(answer: Response, call: GitCall): Promise<Response> {
  logger.error("Git storage refused a request", { status: answer.status, service: call.service });
  await answer.body?.cancel();
  return answer.status === 413
    ? gitRefusal.because({ status: 413, message: "this push is larger than the storage accepts" })
    : gitRefusal.because({
        status: 502,
        message: "Git storage refused the request. Try again in a moment",
      });
}

/** Passes an allowed request on to the storage and streams its answer back. */
export async function forwardGit(request: Request, call: GitCall): Promise<Response> {
  const { repoId, endpoint, service } = call;
  const isPush = service === "git-receive-pack";
  const { remote, plaintext } = await upstream(repoId, isPush ? "write" : "read");
  const isPost = request.method === "POST";
  const query = endpoint === "info/refs" ? `?service=${service}` : "";
  const answer = await fetch(`${remote}/${endpoint}${query}`, {
    method: request.method,
    headers: forwardedHeaders(request, plaintext),
    // Streamed, never buffered; `duplex` is what Node needs for a streamed body.
    ...(isPost ? { body: request.body, duplex: "half" } : {}),
  });
  if (!answer.ok) return refuseForStorage(answer, call);
  if (isPost && isPush) {
    await db.update(repos).set({ updatedAt: new Date() }).where(eq(repos.id, repoId));
  }
  return new Response(answer.body, {
    status: 200,
    headers: {
      "content-type": answer.headers.get("content-type") ?? "application/octet-stream",
      "cache-control": "no-store",
    },
  });
}
