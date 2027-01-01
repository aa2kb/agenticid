import { mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";

import { request } from "../../../support/app";
import { git } from "../../../support/git-server";
import type { GitResult } from "../../../support/git-server";
import type { GitServer } from "../../../support/git-test";
import type { Repository } from "./repo-client";

const remote = (server: GitServer, repo: Repository): string =>
  `${server.url}/git/${repo.id}/${repo.name}.git`;

/** Whether the server lets this token fetch, and push: asked over the wire, as `git` asks. */
const wire = async (repo: Repository, secret: string): Promise<{ fetch: number; push: number }> => {
  const ask = async (service: string): Promise<number> =>
    (
      await request(`/git/${repo.id}/${repo.name}.git/info/refs?service=${service}`, {
        headers: { authorization: `Basic ${btoa(`git:${secret}`)}` },
      })
    ).status;
  return { fetch: await ask("git-upload-pack"), push: await ask("git-receive-pack") };
};
const clone = async (
  server: GitServer,
  repo: Repository,
  secret: string | null,
): Promise<GitResult & { target: string }> => {
  const target = await mkdtemp(path.join(server.folder, "clone-"));
  const result = await git(server.folder, secret, "clone", remote(server, repo), target);
  return { ...result, target };
};
const commit = async (
  cwd: string,
  secret: string,
  { file, text, message }: { file: string; text: string; message: string },
): Promise<GitResult> => {
  await writeFile(path.join(cwd, file), text);
  await git(cwd, secret, "add", file);
  await git(cwd, secret, "commit", "-m", message);
  return git(cwd, secret, "push", "origin", "HEAD:main");
};

/** Exercise the native Git client and check the upload and receive services. */
export const gitAccess = { clone, commit, wire } as const;
