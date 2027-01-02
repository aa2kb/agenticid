import { directoryWrite } from "../directory/directory-write";
import { findUser } from "../directory/find-user";
import { markSync } from "../directory/mark-sync";
import { changeForEvent } from "./change-for-event";
import type { ClerkEvent } from "./change-for-event";

const followed = /^(?:user|organization|organizationMembership)\.(?:created|updated|deleted)$/;

/** Writes one verified event to the directory. An error leaves everything as it was, and Clerk sends the event again. */
export async function applyEvent(event: ClerkEvent): Promise<"absent" | "ignored" | "ok"> {
  const id = event.data.id ?? "";
  if (id === "" && followed.test(event.type)) throw new Error("Missing identity");
  const change = await changeForEvent(event, id);
  const result = await directoryWrite(async (tx) => {
    if (change === "ignored") return change;
    if (change !== "absent") await change(tx);
    await markSync(tx, event.instance_id, "receivedAt");
    return change === "absent" ? change : "ok";
  });
  // Confirm the postcondition after commit. Only a verified sender can receive this receipt.
  if (result === "absent" && (await findUser(id))) {
    throw new Error("Retry concurrent identity change");
  }
  return result;
}
