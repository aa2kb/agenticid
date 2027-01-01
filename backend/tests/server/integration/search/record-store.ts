import { z } from "@hono/zod-openapi";

import { cloudflareBackend } from "@/server/search/cloudflare";

import { searchOutput } from "../../../support/search-output";

type Item = {
  id: string;
  key: string;
  text: string;
  status: string;
  metadata: Record<string, string>;
};
type RemoteStore = {
  client: ReturnType<typeof cloudflareBackend>;
  stores: Map<string, Map<string, Item>>;
  remote: (instance: string) => Map<string, Item>;
  effects: { upload: (name: string) => Promise<void>; remove: () => Promise<void> };
};
/** AI Search as the app's backend, with every instance's items in memory. */
export function remoteSearch(): RemoteStore {
  const stores = new Map<string, Map<string, Item>>();
  const remote = (instance: string): Map<string, Item> =>
    searchOutput.required(stores.get(instance));
  const effects = { upload: async (_name: string) => {}, remove: async () => {} };
  const client = cloudflareBackend(
    {
      create: async (opts) => {
        stores.set(String(opts.id), new Map());
      },
      get: (id) => ({
        items: {
          upload: async (key, text, { metadata }) => {
            await effects.upload(key);
            const item = { id: `item-${key}`, key, text, status: "queued", metadata };
            remote(id).set(item.id, item);
            return item;
          },
          get: (item) => ({
            info: async () => {
              const found = remote(id).get(item);
              if (!found) throw new Error("404");
              return found;
            },
          }),
          delete: async (item) => {
            await effects.remove();
            remote(id).delete(item);
          },
          list: async () => ({ result: [...remote(id).values()] }),
        },
      }),
      search: async (options) => {
        const ids = z
          .object({ instance_ids: z.array(z.string()) })
          .parse(options.ai_search_options).instance_ids;
        return {
          chunks: ids.flatMap((id) =>
            [...remote(id).values()]
              .filter((r) => r.key.startsWith("task__"))
              .map((r) => ({ score: 0.82, instance_id: id, text: r.text, item: r })),
          ),
        };
      },
    },
    { tokenId: "fixture" },
  );
  return { client, stores, remote, effects };
}
