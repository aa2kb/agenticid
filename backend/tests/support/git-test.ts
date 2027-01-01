import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { artifactsSimulator, gitHttpServer } from "./git-server";
import { installRepoStorage } from "./stores";

/** The app's Git address and a folder for the clones. */
export type GitServer = { url: string; folder: string };
type Cleanup = { onCleanup: (clean: () => Promise<void>) => void };

/** A fixture with a new folder, which the server of `startGitServer` removes at the end. */
export async function makeGitFolder(): Promise<string> {
  return mkdtemp(path.join(tmpdir(), "agenticid-git-"));
}

/** A fixture for tests that use the real `git`: one server, with its own storage, per test file. */
export async function startGitServer(
  { folder }: { folder: string },
  { onCleanup }: Cleanup,
): Promise<GitServer> {
  const simulator = await artifactsSimulator();
  installRepoStorage(simulator.storage);
  const { server, url } = await gitHttpServer();
  onCleanup(async () => {
    installRepoStorage(null);
    server.close();
    await simulator.close();
    await rm(folder, { recursive: true, force: true });
  });
  return { url, folder };
}
