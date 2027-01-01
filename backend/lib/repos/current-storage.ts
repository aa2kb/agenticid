import { workerBinding } from "../worker-binding";
import type { RepoStorage } from "./storage-types";

const isRepoStorage = (binding: unknown): binding is RepoStorage =>
  typeof binding === "object" && binding !== null && "create" in binding && "get" in binding;

/** The Artifacts binding, or null without one. Tests replace this function (tests/support/stores.ts). */
export async function configuredRepoStorage(): Promise<RepoStorage | null> {
  const binding = await workerBinding("ARTIFACTS");
  return isRepoStorage(binding) ? binding : null;
}
