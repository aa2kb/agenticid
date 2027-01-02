import type { Avatar } from "../agent/avatar";

/** What the console screens show. Live pages fill it from D1 and R2, sample pages from backend/lib/shared/demo/data.ts. */
export type AgentRef = {
  avatar?: Avatar | undefined;
  slug: string;
  name: string;
  address: string;
};

/** `slug` is null when the manager cannot be shown (its record is incomplete). */
export type ManagerRef = { slug: string | null; name: string };

export type AgentEntry = AgentRef & {
  title: string;
  team: string;
  manager: ManagerRef | null;
  status: "active" | "suspended" | "deactivated";
  messageCount: number;
};

/** For "New agent": whether this person may, and the fixed end of the new address. */
export type AgentCreation = { allowed: boolean; suffix: string };

export type InboxMessage = {
  id: string;
  /** `in` was received by the agent, `out` was sent by it. */
  direction: "in" | "out";
  /** The conversation this message belongs to. */
  threadId: string;
  /** The first recipient, for sent mail. */
  toName: string;
  toAddress: string;
  subject: string;
  fromName: string;
  fromAddress: string;
  agent: AgentRef;
  receivedAt: number;
  attachmentCount: number;
};

/** `href` is null when there is nothing to download (sample data). */
export type MessageFile = {
  id: string;
  filename: string;
  sizeBytes: number;
  href: `/api/messages/${string}/attachments/${string}` | null;
};

export type MessageDetail = InboxMessage & {
  /** Everyone the message was addressed to. */
  recipients: { address: string; name: string }[];
  /** The whole conversation, oldest first, received and sent mail together; empty for a lone message. */
  conversation: InboxMessage[];
  /** Plain text only; HTML mail is shown as its text. */
  body: string;
  files: MessageFile[];
  rawHref: `/api/messages/${string}/raw` | null;
};

export type Delivery = {
  id: string;
  messageId: string;
  subject: string;
  event: string;
  endpoint: string;
  attempt: number;
  httpStatus: number;
  result: "delivered" | "retrying" | "failed";
  attemptedAt: number;
};

/** `next` is the cursor of the following page, or null at the end. */
export type MessagePage = { messages: InboxMessage[]; next: string | null };

export type InboxData = MessagePage & {
  /** False while no mail is routed to this app (MAIL_DELIVERY). */
  deliveryOn: boolean;
  /** The search text, or "" for none. */
  q: string;
  agents: AgentRef[];
  /** The slug the list is filtered by, or null for all agents. */
  agentFilter: string | null;
  selected: MessageDetail | null;
};

/**
 * Shown while the session has no workspace: workspaces to open, and whether one may be created.
 * `unchecked`: the memberships could not be read, so nothing is offered until they can.
 */
/** `atLimit`: this person may create workspaces but has created as many as allowed. */
export type WorkspaceSetup = {
  open: { orgId: string; name: string }[];
  canCreate: boolean;
  atLimit?: boolean;
  unchecked?: true;
};

export type Console = {
  /** A guarded shell with section reads enabled. */
  progressive?: boolean;
  mode: "live" | "sample";
  /** "": the signed-in console, at the root of the app host. "/preview/agentframe-app" is the Agentframe redesign preview (issue 140): sample data, nothing signed in. */
  basePath: "" | "/demo" | "/preview/agentframe-app";
  /** Null: the session has no workspace yet. */
  workspaceName: string | null;
  /** The Clerk organization of the open workspace (signed-in console only). */
  orgId?: string;
  account: { name: string; email: string } | null;
  /** The workspace's agents, for the search menu. */
  agents: AgentRef[];
  setup?: WorkspaceSetup;
};

export type HomeStats = {
  activeAgents: number;
  deactivatedAgents: number;
  /** Messages per UTC day for the last 14 days, oldest first. */
  days: number[];
  messageCount: number;
  storedBytes: number;
  /** Most mail in the last 30 days first. */
  busiest: { slug: string; name: string; count: number }[];
  activity: AuditEntry[];
};

export type HomeData = HomeStats & {
  /** Every agent, whatever its status; 0 means the workspace is still empty. */
  agentCount: number;
  /** False while no mail is routed to this app (MAIL_DELIVERY). */
  deliveryOn: boolean;
  /** Null where nothing can be added (the sample, or no workspace yet). */
  creation: AgentCreation | null;
};

export type Member = { name: string; email: string; role: "Owner" | "Admin" | "Viewer" };

export type ApiKeyEntry = {
  name: string;
  prefix: string;
  scope: string;
  lastUsedAt: number | null;
};

export type AuditEntry = { id: string; at: number; action: string; actor: string; target: string };

/** `members` and `apiKeys` are null while the feature is not available. */
export type SettingsData = {
  members: Member[] | null;
  apiKeys: ApiKeyEntry[] | null;
  domain: { name: string; addressPattern: string } | null;
  audit: AuditEntry[];
};

/** A key of an agent as the console lists it: never the key itself, which is shown once when it is issued. */
export type AgentKey = {
  id: string;
  name?: string;
  prefix: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};
