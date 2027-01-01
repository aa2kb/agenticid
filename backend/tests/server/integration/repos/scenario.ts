import { writeFile } from "node:fs/promises";
import path from "node:path";

import { expect } from "vitest";
import { z } from "zod";

import { git } from "../../../support/git-server";
import type { Cast } from "./cast";
import { normalizeReply } from "./normalize-reply";
import type { Surface, Outcome } from "./surface";

type Trace = { step: string; code: string | null; data: unknown }[];

type Step = (
  name: string,
  run: Promise<Outcome>,
  keep?: (data: unknown) => unknown,
) => Promise<unknown>;

type Run = { surface: Surface; step: Step; actors: Cast };
const identity = z.object({ id: z.string() });
const created = z.object({ repository: identity });
const granted = z.object({ grant: identity });
const minted = z.object({ token: identity });
const candidates = z.object({ agents: z.array(identity), people: z.array(identity) });
const activity = z.looseObject({ events: z.array(z.record(z.string(), z.unknown())) });
const revision = z.object({ commit: z.object({ sha: z.string() }) });

async function createPrivateRepo({
  surface,
  step,
  actors: { owner, stranger },
}: Run): Promise<string> {
  const { repository } = created.parse(
    await step("create", surface.create(owner, "warehouse-sync", "Nightly stock sync")),
  );
  const id = repository.id;
  await step("create: name taken", surface.create(owner, "Warehouse-Sync"));
  await step("create: bad name", surface.create(owner, "bad.git"));
  await step("list mine", surface.list(owner, "mine"));
  await step("list shared, none", surface.list(owner, "shared"));
  await step("get", surface.get(owner, id));
  await step("connect", surface.connect(owner, id));
  await step("files: empty", surface.files(owner, id));
  await step("branches: empty", surface.branches(owner, id));
  for (const [what, run] of [
    ["get", () => surface.get(stranger, id)],
    ["connect", () => surface.connect(stranger, id)],
    ["files", () => surface.files(stranger, id)],
    ["mint", () => surface.mint(stranger, id, { scope: "read" })],
    ["access", () => surface.access(stranger, id)],
    ["activity", () => surface.activity(stranger, id)],
  ] as const) {
    await step(`stranger: ${what}`, run());
  }

  return id;
}

async function push(
  { server, owner }: Pick<Cast, "server" | "owner">,
  id: string,
  secret: string,
): Promise<void> {
  const target = path.join(server.folder, `p-${owner.id}`);
  const remote = `${server.url}/git/${id}/warehouse-sync.git`;
  expect((await git(server.folder, secret, "clone", remote, target)).ok).toBe(true);
  await writeFile(path.join(target, "README.md"), "# Warehouse sync\n");
  for (const args of [
    ["checkout", "-B", "main"],
    ["add", "README.md"],
    ["commit", "-m", "Add README"],
  ]) {
    await git(target, secret, ...args);
  }
  const pushed = await git(target, secret, "push", "origin", "HEAD:main");
  expect(pushed.ok, pushed.output).toBe(true);
}

async function browse(
  { surface, step, actors: { owner, stranger, server } }: Run,
  id: string,
): Promise<void> {
  await step(
    "mint: too short",
    surface.mint(owner, id, { scope: "read", expiresIn: 59 }),
    () => null,
  );
  const made = await step(
    "mint write",
    surface.mint(owner, id, { scope: "write", expiresIn: 3600 }),
  );
  const secret = z.object({ secret: z.string() }).parse(made).secret;
  await push({ server, owner }, id, secret);
  await step("branches", surface.branches(owner, id));
  const files = await step("files", surface.files(owner, id));
  await step("files: unknown ref", surface.files(owner, id, "nope"));
  await step("file", surface.file(owner, id, "README.md"));
  await step("download", surface.content(owner, id, "README.md"));
  await step("download denied", surface.content(stranger, id, "README.md"));
  await step("file: missing", surface.file(owner, id, "nope.txt"));
  await step("commits", surface.commits(owner, id));
  await step("commit", surface.commit(owner, id, revision.parse(files).commit.sha));
  await step("commit: missing", surface.commit(owner, id, "0".repeat(40)));
}

async function share(
  { surface, step, actors: { owner, member, stranger } }: Run,
  id: string,
): Promise<void> {
  await step("candidates", surface.candidates(owner, id), (value) => {
    const { agents, people } = candidates.parse(value);
    return [...agents, ...people].filter((person) => person.id === member.id).length;
  });
  const { grant } = granted.parse(
    await step(
      "grant read",
      surface.grant(owner, id, { subjectType: member.type, subjectId: member.id, role: "read" }),
    ),
  );
  await step(
    "grant: nobody",
    surface.grant(owner, id, {
      subjectType: member.type,
      subjectId: `${member.type === "agent" ? "ag" : "us"}_nobody_at_all`,
      role: "read",
    }),
  );
  await step("access", surface.access(owner, id));
  await step("list shared", surface.list(member, "shared"));
  await step("member: access", surface.access(member, id));
  await step(
    "member: grant",
    surface.grant(member, id, { subjectType: member.type, subjectId: stranger.id, role: "read" }),
  );
  await step("member: mint write refused", surface.mint(member, id, { scope: "write" }));
  const readToken = minted.parse(
    await step("member: mint read", surface.mint(member, id, { scope: "read" })),
  );
  await step("member: tokens", surface.tokens(member, id));
  await step("owner cannot revoke a member's token", surface.unmint(owner, id, readToken.token.id));
  await step("update to write", surface.update(owner, id, { grantId: grant.id, role: "write" }));
  await step("member: mint write", surface.mint(member, id, { scope: "write" }));
  await step("update to read", surface.update(owner, id, { grantId: grant.id, role: "read" }));
  await step("member: tokens after downgrade", surface.tokens(member, id));
  await step("member: revoke own", surface.unmint(member, id, readToken.token.id));
  await step("revoke grant", surface.revoke(owner, id, grant.id));
  await step("member: gone", surface.get(member, id));
  await step("member: tokens gone", surface.tokens(member, id));
  await step("activity", surface.activity(owner, id), (value) => {
    const data = activity.parse(value);
    return { ...data, events: data.events.map((event) => ({ ...event, id: undefined })) };
  });
}

/** Compare the complete original responses across the three repository surfaces. */
export async function scenario(surface: Surface, actors: Cast): Promise<Trace> {
  const trace: Trace = [];
  const walk = normalizeReply(actors);
  const step: Step = async (name, run, keep = (value) => value) => {
    const answer = await run;
    trace.push({ step: name, code: answer.code, data: answer.ok ? walk(keep(answer.data)) : null });
    return answer.data;
  };
  const run = { surface, step, actors };
  const id = await createPrivateRepo(run);
  await browse(run, id);
  await share(run, id);
  return trace;
}
