/** Vitest setup: lets a test choose the stores (stores.ts). Until it does, the configured ones answer as in production. */
import { vi } from "vitest";

vi.mock("@/server/databases/current-store", { spy: true });
vi.mock("@/server/databases/page-store", { spy: true });
vi.mock("@/server/drive/current-store", { spy: true });
vi.mock("@/server/repos/current-storage", { spy: true });
vi.mock("@/server/search/cloud-backend", { spy: true });
vi.mock("@/server/search/connected-for", { spy: true });
