import { agents, mailboxes, messages, workspaces } from "@schema";
import { db } from "void/db";

import { DAY_MS } from "@/lib/console/stats";

import { uniqueName } from "../../../support/unique-name";

const MIDNIGHT = Date.parse("2026-12-20T00:00:00Z");

/** The moment the tests read Home. */
export const NOW = Date.parse("2026-12-20T15:00:00Z");

/** Midnight (UTC) that many days before the test day, moved by `ms`. */
export function daysAgo(days: number, ms = 0): Date {
  return new Date(MIDNIGHT - days * DAY_MS + ms);
}

/** A workspace with the named agents and a mailbox each. */
export async function seedTeam(slug: string, names: string[]): Promise<string> {
  const createdAt = daysAgo(60);
  const workspaceId = `ws_${slug}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug,
    name: slug,
    clerkOrgId: `org_${slug}`,
    mailDomain: "mail.agenticid.cloud",
    createdAt,
  });
  for (const name of names) {
    await db.insert(agents).values({
      id: `ag_${slug}_${name}`,
      workspaceId,
      slug: name,
      displayName: name.toUpperCase(),
      createdAt,
    });
    await db.insert(mailboxes).values({
      id: `mb_${slug}_${name}`,
      workspaceId,
      agentId: `ag_${slug}_${name}`,
      address: `${name}.${slug}@mail.agenticid.cloud`,
      createdAt,
    });
  }
  return workspaceId;
}

type Received = { at: Date; bytes?: number };

/** One message in an agent's mailbox; returns its id. */
export async function seedMail(
  slug: string,
  agent: string,
  { at, bytes = 100 }: Received,
): Promise<string> {
  const id = uniqueName("msg_");
  await db.insert(messages).values({
    id,
    workspaceId: `ws_${slug}`,
    agentId: `ag_${slug}_${agent}`,
    mailboxId: `mb_${slug}_${agent}`,
    envelopeFrom: "a@example.com",
    envelopeTo: `${agent}.${slug}@mail.agenticid.cloud`,
    fromAddress: "a@example.com",
    subject: "x",
    sizeBytes: bytes,
    rawKey: `raw/${id}`,
    receivedAt: at,
  });
  return id;
}
