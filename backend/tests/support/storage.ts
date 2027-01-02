/**
 * In-memory stand-in for R2. Each test file that mocks the module gets its own, empty one.
 * Use it with: vi.mock("void/storage", async () => (await import("../../support/storage")).voidStorageMock());
 * Tests read and write it through `storage` from "void/storage", as the app does (see also stored-files.ts).
 */
type StoredBody = { body: ReadableStream; arrayBuffer: () => Promise<ArrayBuffer> };
type MemoryStorage = {
  put: (key: string, body: ArrayBuffer | Uint8Array) => Promise<void>;
  list: (query?: { prefix?: string; limit?: number }) => Promise<{ objects: { key: string }[] }>;
  get: (key: string) => Promise<StoredBody | null>;
  delete: (keys: string | string[]) => Promise<void>;
};

function memoryStorage(): MemoryStorage {
  const objects = new Map<string, Uint8Array>();
  return {
    async put(key: string, body: ArrayBuffer | Uint8Array) {
      objects.set(key, new Uint8Array(body as ArrayBuffer));
    },
    async list({ prefix = "", limit = 1000 }: { prefix?: string; limit?: number } = {}) {
      return {
        objects: [...objects.keys()]
          .filter((k) => k.startsWith(prefix))
          .slice(0, limit)
          .map((key) => ({ key })),
      };
    },
    async get(key: string) {
      const body = objects.get(key);
      return body
        ? {
            body: new Blob([new Uint8Array(body)]).stream(),
            arrayBuffer: async () => new Uint8Array(body).buffer,
          }
        : null;
    },
    async delete(keys: string | string[]) {
      for (const key of [keys].flat()) objects.delete(key);
    },
  };
}

export function voidStorageMock(): { storage: MemoryStorage } {
  return { storage: memoryStorage() };
}
