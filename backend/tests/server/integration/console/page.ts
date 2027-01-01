import { z } from "zod";

import { request } from "../../../support/app";
import { sessionToken } from "../../../support/clerk";

/** Issue a session for one workspace member. */
export function member(org: string): string {
  return sessionToken({
    sub: `user_${org}`,
    email: `member@${org}.example`,
    o: { id: `org_${org}` },
  });
}

/** Keep extra keys visible when a test scans the whole document for private data. */
export async function page<Shape extends z.ZodType>(
  path: string,
  org: string,
  schema: Shape,
): Promise<z.output<Shape>> {
  const response = await request(path, { cookie: member(org), document: true });
  return schema.parse(await response.json());
}

const agent = z.looseObject({ slug: z.string() });
const message = z.looseObject({ id: z.string(), direction: z.string() });
const selected = z.looseObject({
  files: z.array(z.unknown()),
  conversation: z.array(z.looseObject({ id: z.string() })),
});
const inboxDocument = z.looseObject({
  console: z.looseObject({ workspaceName: z.string().nullable() }),
  inbox: z.looseObject({
    agents: z.array(agent),
    messages: z.array(message),
    selected: selected.nullable(),
    agentFilter: z.string().nullable(),
    q: z.string(),
    next: z.string().nullable(),
    deliveryOn: z.boolean(),
  }),
});

/** Validate the complete inbox state, including empty and inaccessible workspaces. */
export function inboxPage(path: string, org: string): Promise<z.output<typeof inboxDocument>> {
  return page(path, org, inboxDocument);
}

/** Fields used by the workspace and permissions tests. */
export const pages = {
  agents: z.looseObject({ agents: z.array(agent) }),
  home: z.looseObject({
    home: z.looseObject({ activity: z.array(z.unknown()), deliveryOn: z.boolean() }),
  }),
  settings: z.looseObject({
    console: z.looseObject({ agents: z.array(agent) }),
    settings: z.looseObject({
      domain: z.unknown(),
      audit: z.array(z.looseObject({ id: z.string(), actor: z.string(), target: z.string() })),
    }),
  }),
  profile: z.looseObject({ agent: z.unknown() }),
  reports: z.looseObject({ reports: z.array(z.unknown()) }),
  sample: z.looseObject({ console: z.unknown(), delivery: z.unknown().optional() }),
  shell: z.looseObject({ console: z.looseObject({ workspaceName: z.string().nullable() }) }),
};
