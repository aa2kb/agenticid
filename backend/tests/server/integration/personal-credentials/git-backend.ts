import type * as backend from "@/server/repos/backend";

type Handle = {
  info: () => Promise<{ remote: string }>;
  createToken: () => Promise<{ plaintext: string }>;
};
type GitBackend = Omit<typeof backend, "withRepo"> & {
  withRepo: (id: string, work: (handle: Handle) => unknown) => unknown;
};

/** The repository store with one stand-in repository behind every id. */
export function gitBackendMock(actual: typeof backend): GitBackend {
  return {
    ...actual,
    withRepo: (_id, work) =>
      work({
        info: async () => ({ remote: "https://storage.invalid" }),
        createToken: async () => ({ plaintext: "fixture" }),
      }),
  };
}
