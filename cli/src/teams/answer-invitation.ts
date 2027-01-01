import { request } from "../api/request";
import { readArgument } from "../flags/read-argument";
import { showAnswer } from "../output/show-answer";
import type { Context } from "../types";

type Answer =
  | "POST /v1/invitations/{id}/accept"
  | "POST /v1/invitations/{id}/decline"
  | "POST /v1/invitations/{id}/revoke";

/** Accepts, declines or withdraws an invitation, and says what it is now. */
export async function answerInvitation(context: Context, name: Answer): Promise<void> {
  const answer = await request(context, name, { path: { id: readArgument(context, 0) } });
  const { id, status } = answer.invitation;
  showAnswer(context, answer, () => `Invitation ${id} is ${status}\n`);
}
