/** The stores a test uses instead of the configured ones. Pass null to go back to the configured one. */
import { vi } from "vitest";

import { databaseStore } from "@/server/databases/current-store";
import { pageStore } from "@/server/databases/page-store";
import { protectStore } from "@/server/databases/protect-store";
import type { DatabaseStore } from "@/server/databases/store";
import type { BucketStore } from "@/server/drive/bucket-store";
import { bucketStore } from "@/server/drive/current-store";
import { configuredRepoStorage } from "@/server/repos/current-storage";
import type { RepoStorage } from "@/server/repos/storage-types";
import { cloudBackend } from "@/server/search/cloud-backend";
import { connectedFor } from "@/server/search/connected-for";
import type { SearchBackend } from "@/server/search/types";

import { memoryBucket } from "./memory-bucket";
import type { MemoryBucket } from "./memory-bucket";

export function installDatabases(store: DatabaseStore | null): void {
  vi.mocked(databaseStore).mockReset();
  vi.mocked(pageStore).mockReset();
  if (!store) return;
  const guarded = protectStore(store);
  vi.mocked(databaseStore).mockReturnValue(guarded);
  vi.mocked(pageStore).mockReturnValue(guarded);
}

export function installDrive(store: BucketStore | null): void {
  vi.mocked(bucketStore).mockReset();
  if (store) vi.mocked(bucketStore).mockReturnValue(store);
}

/** Gives the test empty drive buckets in memory. */
export function installMemoryDrive(): MemoryBucket {
  const store = memoryBucket();
  installDrive(store);
  return store;
}

export function installRepoStorage(storage: RepoStorage | null): void {
  vi.mocked(configuredRepoStorage).mockReset();
  if (storage) vi.mocked(configuredRepoStorage).mockResolvedValue(storage);
}

/** For a backend with connected sources, also the workspaces it serves (all when omitted). */
export function installSearch(backend: SearchBackend | null, workspaces?: readonly string[]): void {
  vi.mocked(cloudBackend).mockReset();
  vi.mocked(connectedFor).mockReset();
  if (!backend) return;
  vi.mocked(cloudBackend).mockResolvedValue(backend);
  vi.mocked(connectedFor).mockImplementation((id) => !workspaces || workspaces.includes(id));
}

type Stores = { databases?: DatabaseStore; drive?: BucketStore; repos?: RepoStorage };
/** Installs several stores at once; the ones left out are the configured ones again. */
export function installStores({ databases, drive, repos }: Stores): void {
  installDatabases(databases ?? null);
  installDrive(drive ?? null);
  installRepoStorage(repos ?? null);
}
