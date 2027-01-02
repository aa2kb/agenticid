import { notFound } from "../api/not-found";
import { attachmentDownload } from "../inbox/attachment-download";
import type { Actor } from "../keys/actor";
import { findOwn } from "./find-own";

/** One file of the agent's own mail as an opaque download. */
export async function attachmentOwn(
  actor: Actor,
  id: string,
  attachmentId: string,
): Promise<Response> {
  await findOwn(actor, id);
  const response = await attachmentDownload(actor.workspaceId, id, attachmentId);
  if (!response) throw notFound();
  return response;
}
