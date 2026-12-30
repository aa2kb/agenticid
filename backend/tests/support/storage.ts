/**
 * In-memory stand-in for R2.
 * Use it with: vi.mock("void/storage", async () => (await import("../../support/storage")).voidStorageMock());
 */
export const objects = new Map<string, Uint8Array>();

export function voidStorageMock() {
  return {
    storage: {
      async put(key: string, body: ArrayBuffer | Uint8Array) {
        objects.set(key, new Uint8Array(body as ArrayBuffer));
      },
      async get(key: string) {
        const body = objects.get(key);
        return body ? { body: new Blob([body.slice()]).stream(), arrayBuffer: async () => body.slice().buffer } : null;
      },
      async delete(keys: string | string[]) {
        for (const key of [keys].flat()) objects.delete(key);
      },
    },
  };
}
