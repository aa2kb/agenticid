import { dayOf } from "@/lib/console/day-of";

import { listAudit } from "../../audit";
import { ACTIVITY_LIMIT } from "../../home";
import { agentCounts } from "../../home/agent-counts";
import { busiestAgents } from "../../home/busiest-agents";
import { messagesPerDay } from "../../home/messages-per-day";
import { storedMail } from "../../home/stored-mail";
import { readMessage } from "../../inbox/read-message";
import type { Workspace } from "../../workspaces";
import { mailDomain } from "../mail-domain";
import { agentDirectory } from "./agent-directory";
import { keysPart } from "./keys-part";
import { messageTotal } from "./message-total";
import { PART_PAGE_SIZE } from "./part-input";
import type { Part, PartInput } from "./part-input";
import { peoplePart } from "./people-part";

type Reader = (workspace: Workspace, input: PartInput) => unknown;

/** Answered when a section needs a name or an id that was not sent. */
export const MISSING: unique symbol = Symbol("missing");

const pageOf = (
  { id }: Workspace,
  { offset }: PartInput,
): { workspaceId: string; offset: number } => ({ workspaceId: id, offset });

const today = (): number => dayOf(Date.now());

const READERS: Readonly<Record<Part, Reader>> = {
  directory: async (workspace, input) => agentDirectory.list(pageOf(workspace, input)),
  org: async (workspace, input) => agentDirectory.org(pageOf(workspace, input)),
  agent: async (workspace, input) =>
    input.slug ? agentDirectory.agent(pageOf(workspace, input), input.slug) : MISSING,
  reports: async (workspace, input) =>
    input.slug ? agentDirectory.reports(pageOf(workspace, input), input.slug) : MISSING,
  people: async ({ id }, { offset }) => peoplePart(id, offset),
  keys: async ({ id }, input) => keysPart(id, input),
  counts: async ({ id }) => agentCounts(id),
  days: async ({ id }) => messagesPerDay(id, today()),
  total: async ({ id }) => messageTotal(id),
  storage: async ({ id }) => {
    const { storedBytes } = await storedMail(id);
    return storedBytes;
  },
  busiest: async ({ id }) => busiestAgents(id, today()),
  activity: async ({ id }) => listAudit(id, ACTIVITY_LIMIT),
  domain: (workspace) => mailDomain(workspace),
  audit: async ({ id }, { offset }) => listAudit(id, PART_PAGE_SIZE, offset),
  message: async ({ id }, { message }) => (message ? readMessage(id, message) : MISSING),
};

/** The data of one section of one workspace. */
export async function readPart(workspace: Workspace, input: PartInput): Promise<unknown> {
  const data: unknown = await READERS[input.part](workspace, input);
  return data;
}
