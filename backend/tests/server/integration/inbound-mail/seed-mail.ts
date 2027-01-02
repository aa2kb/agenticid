import { agents, mailboxes, messages, workspaces } from "@schema";
import { db } from "void/db";

const createdAt = new Date();

type Owner = { agentId: string; mailboxId: string };
type Earlier = Partial<Owner> & { receivedAt?: Date };

/** A workspace with one agent, "test", and its mailbox. */
export async function seedMailbox(slug: string): Promise<void> {
  const workspaceId = `ws_${slug}`;
  const domain = "mail.agenticid.cloud";
  await db
    .insert(workspaces)
    .values({ id: workspaceId, slug, name: slug, mailDomain: domain, createdAt });
  const agent = { id: `ag_${slug}`, slug: "test", displayName: "test" };
  await db.insert(agents).values({ ...agent, workspaceId, createdAt });
  const address = `test.${slug}@${domain}`;
  await db
    .insert(mailboxes)
    .values({ id: `mb_${slug}`, workspaceId, agentId: agent.id, address, createdAt });
}

/** Earlier mail of one agent of the sampletenant workspace, written straight to the database. */
export async function seedEarlierMail(total: number, earlier: Earlier = {}): Promise<void> {
  const { agentId = "ag_sampletenant", mailboxId = "mb_sampletenant" } = earlier;
  const { receivedAt = new Date() } = earlier;
  for (let index = 0; index < total; index += 1) {
    const id = `msg_${agentId}_${receivedAt.getTime()}_${index}`;
    await db.insert(messages).values({
      id,
      workspaceId: "ws_sampletenant",
      agentId,
      mailboxId,
      envelopeFrom: "flood@example.com",
      envelopeTo: "test.sampletenant@mail.agenticid.cloud",
      fromAddress: "flood@example.com",
      sizeBytes: 1,
      rawKey: `filler/${id}`,
      receivedAt,
    });
  }
}
