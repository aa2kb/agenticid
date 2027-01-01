import { beforeEach, vi } from "vitest";

import { installMemoryDrive } from "../../../support/stores";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

beforeEach(() => installMemoryDrive());
