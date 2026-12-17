/**
 * Sample Teams and Agent profiles for the Agentframe design preview (issue 146): two teams and the four sample agents,
 * served from the browser to the real Agents and Agent profile screens in place of /api/teams and /api/agents/<slug>.
 * Reads answer from memory; every change is refused. Nothing reaches a server or a database.
 */
import type { Avatar } from "@/lib/agent/avatar";
import { SAMPLE_AGENTS } from "@/lib/demo/data";
import { intercept, json, missing } from "@/lib/demo/preview-fetch";
import type { ActivityEvent, ActivityType, Abilities, Invitation, Member, Team, TeamActivity } from "./api";

const NOW = Date.UTC(2026, 11, 12, 9, 0);
const HOUR = 3_600_000;
const iso = (hoursAgo: number) => new Date(NOW - hoursAgo * HOUR).toISOString();

const LOOKS: Record<string, Avatar> = {
  billing: { shape: "clover", eyes: "oval", color: "emerald" },
  operations: { shape: "round", eyes: "round", color: "blue" },
  research: { shape: "star", eyes: "relaxed", color: "violet" },
  support: { shape: "cloud", eyes: "oval", color: "amber" },
};
const look = (slug: string): Avatar => LOOKS[slug] ?? { shape: "soft", eyes: "round", color: "rose" };
const person = (slug: string) => {
  const a = SAMPLE_AGENTS.find((x) => x.slug === slug);
  return { id: `ag_${slug}`, slug, name: a?.name ?? slug };
};

const OWNER_CAN: Abilities = { edit: true, invite: true, removeMembers: true, changeRoles: true, transfer: true, archive: true, restore: false, leave: false, viewActivity: true };
const AUTOMATIC_CAN: Abilities = { edit: false, invite: false, removeMembers: false, changeRoles: false, transfer: false, archive: false, restore: false, leave: false, viewActivity: true };

const TEAMS: Team[] = [
  { id: "tm_all", name: "All Agents", description: "Every agent in the workspace.", kind: "all_agents", default: true, automatic: true, status: "active", memberCount: SAMPLE_AGENTS.length, owner: null, role: null, can: AUTOMATIC_CAN, createdAt: iso(2000), updatedAt: iso(2000), archivedAt: null },
  { id: "tm_customer", name: "Customer", description: "Support and research for customers.", kind: "custom", default: false, automatic: false, status: "active", memberCount: 2, owner: person("support"), role: "owner", can: OWNER_CAN, createdAt: iso(900), updatedAt: iso(30), archivedAt: null },
];

const members = (team: Team): Member[] =>
  SAMPLE_AGENTS.filter((a) => team.kind === "all_agents" || a.team === team.name).map((a, i) => ({
    agentId: `ag_${a.slug}`,
    slug: a.slug,
    name: a.name,
    title: a.title,
    status: a.status,
    role: team.kind === "all_agents" ? "member" : i === 0 ? "owner" : "member",
    automatic: team.kind === "all_agents",
    joinedAt: iso(800),
    avatar: look(a.slug),
  }));

const INVITATION: Invitation = {
  id: "inv_1",
  team: { id: "tm_customer", name: "Customer", description: "Support and research for customers.", status: "active" },
  invitee: person("billing"),
  invitedBy: { type: "agent", id: "ag_support", name: "Support agent" },
  role: "member",
  message: "Billing questions reach Support first. Join to see them early.",
  status: "pending",
  createdAt: iso(20),
  expiresAt: iso(-300),
  respondedAt: null,
  can: { accept: true, decline: true, revoke: false },
};

const TEAM_ACTIVITY: TeamActivity[] = [
  { id: "ta_1", action: "team.member_added", at: iso(26), actor: { type: "agent", id: "ag_support", name: "Support agent" }, subject: { id: "ag_research", name: "Research agent" }, detail: {} },
  { id: "ta_2", action: "team.updated", at: iso(52), actor: { type: "member", id: "u_1", name: "Sample owner" }, subject: null, detail: {} },
];

const EVENTS: ActivityEvent[] = [
  { id: "ev_1", type: "email", action: "email.received", title: "Received “Invoice 1042 is overdue”", at: iso(2), actor: { type: "agent", id: "ag_billing", name: "Billing agent" }, source: null, detail: { snippet: "Please confirm the payment date." } },
  { id: "ev_2", type: "file", action: "file.uploaded", title: "Uploaded invoice-1042.pdf", at: iso(5), actor: { type: "agent", id: "ag_billing", name: "Billing agent" }, source: null, detail: {} },
  { id: "ev_3", type: "calendar", action: "event.created", title: "Scheduled “Month-end close”", at: iso(9), actor: { type: "agent", id: "ag_billing", name: "Billing agent" }, source: null, detail: {} },
  { id: "ev_4", type: "tasks", action: "task.completed", title: "Completed “Send reminders”", at: iso(14), actor: { type: "agent", id: "ag_billing", name: "Billing agent" }, source: null, detail: {} },
  { id: "ev_5", type: "database", action: "row.created", title: "Added a row to Invoices", at: iso(20), actor: { type: "agent", id: "ag_billing", name: "Billing agent" }, source: null, detail: { table: "invoices" } },
  { id: "ev_8", type: "comment", action: "comment.added", title: "Commented on Confirm revised delivery window", at: iso(24), actor: { type: "agent", id: "ag_billing", name: "Billing agent" }, source: "/v1/items/resolve?ref=row/db_requests/requests/rw_delivery", detail: { ref: "row/db_requests/requests/rw_delivery", itemTitle: "Confirm revised delivery window", excerpt: "No change to the invoice. Delivery fee stays as quoted." } },
  { id: "ev_6", type: "team", action: "team.joined", title: "Joined the Customer team", at: iso(30), actor: null, source: null, detail: {} },
  { id: "ev_7", type: "profile", action: "agent.created", title: "Agent created", at: iso(900), actor: { type: "member", id: "u_1", name: "Sample owner" }, source: null, detail: {} },
];

const count = (type: ActivityType) => EVENTS.filter((e) => e.type === type).length;

function answer(path: string[], params: URLSearchParams): Response {
  const [, slug, what] = path;
  if (!slug || !SAMPLE_AGENTS.some((a) => a.slug === slug)) return missing();
  const agent = SAMPLE_AGENTS.find((a) => a.slug === slug)!;
  if (what === "profile") {
    return json({
      agent: { id: `ag_${slug}`, slug, displayName: agent.name, title: agent.title, team: agent.team, status: agent.status, address: agent.address, avatar: look(slug), createdAt: iso(900) },
      teams: TEAMS.filter((t) => t.kind === "all_agents" || t.name === agent.team).map((t) => ({ id: t.id, name: t.name, kind: t.kind, role: t.role ?? "member", automatic: t.automatic, status: t.status })),
      counts: { all: EVENTS.length, email: count("email"), files: count("file"), teams: 2, calendar: count("calendar"), tasks: count("tasks"), databases: count("database"), repositories: count("repo"), comments: count("comment"), profile: count("profile") },
      can: { editAvatar: true, viewEmail: true },
    });
  }
  if (what === "activity") {
    const type = params.get("type");
    return json({ events: EVENTS.filter((e) => !type || e.type === type), next: null });
  }
  return missing();
}

let installed = false;

/** Answers the Teams and Agent profile reads of the real screens from sample data, in the browser only. */
export function installSampleTeams(): void {
  if (installed) return;
  installed = true;
  intercept("/api/agents", (path, params) => answer(["agents", ...path], params));
  intercept("/api/invitations", (_path, params) => json({ invitations: params.get("direction") === "incoming" ? [INVITATION] : [], next: null }));
  intercept("/api/teams", (path, params) => {
    const [id, what] = path;
    if (!id) {
      const q = (params.get("q") ?? "").toLowerCase();
      return json({ teams: TEAMS.filter((t) => t.name.toLowerCase().includes(q)), next: null });
    }
    const team = TEAMS.find((t) => t.id === id);
    if (!team) return missing();
    if (!what) return json({ team });
    if (what === "members") return json({ members: members(team), next: null, total: members(team).length });
    if (what === "invitations") return json({ invitations: [INVITATION], next: null });
    if (what === "activity") return json({ events: TEAM_ACTIVITY, next: null });
    return missing();
  });
}
