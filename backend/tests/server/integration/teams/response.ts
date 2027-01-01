import { z } from "zod";

type Reply = { readonly data: unknown };
const payload = z.record(z.string(), z.unknown());
const text = z.string();
const identity = z.looseObject({ id: text });
const avatar = z.looseObject({ color: text, shape: text, eyes: text });
const membership = z.looseObject({ id: text, name: text, role: text });
const directoryEntry = z.looseObject({ slug: text, teams: membership.array() });
const member = z.looseObject({ slug: text, role: text, automatic: z.boolean(), avatar });
const event = z.looseObject({ id: text, action: text });
const drive = identity.extend({ kind: text });
const drives = field("drives", drive.array());
const grants = identity.extend({ subject: identity }).array();

function field<Value>(name: string, schema: z.ZodType<Value>): (reply: Reply) => Value {
  return ({ data }) => schema.parse(payload.parse(data)[name]);
}

/** Validate fields read by Teams tests while retaining unrecognized properties for privacy assertions. */
export const read = {
  agent: field("agent", z.looseObject({ slug: text, avatar })),
  agents: field("agents", directoryEntry.array()),
  avatar: field("avatar", avatar),
  can: field("can", z.looseObject({ viewEmail: z.boolean(), editAvatar: z.boolean() })),
  counts: field("counts", z.looseObject({ all: z.number(), email: z.number(), files: z.number() })),
  drive: field("drive", identity),
  drives,
  privateDrive(reply: Reply): string {
    const personal = drives(reply).find((entry) => entry.kind === "private");
    if (!personal) throw new Error("Expected a private drive");
    return personal.id;
  },
  error: field("error", z.looseObject({ code: text })),
  event: field("event", event),
  events: field("events", event.array()),
  grant: field("grant", identity),
  grants: field("grants", grants),
  invitation: field("invitation", identity),
  invitations: field("invitations", identity.array()),
  key: field("key", text),
  member: field("member", z.looseObject({ role: text })),
  members: field("members", member.array()),
  memberships: field("teams", membership.array()),
  next: field("next", text.nullable()),
  cursor: field("next", text.min(1)),
  team: field("team", identity.extend({ owner: identity.extend({ slug: text }), status: text })),
  teams: field("teams", identity.extend({ name: text, memberCount: z.number() }).array()),
  total: field("total", z.number()),
  warnings: field("warnings", z.looseObject({ code: text }).array()),
  workspace: field("workspace", identity.extend({ orgId: text })),
} as const;
