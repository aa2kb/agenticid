import { env } from "void/env";

import { workerBinding } from "../worker-binding";
import type { AiSearchBinding } from "./ai-search-binding";
import { cloudflareBackend } from "./cloudflare";
import type { SearchBackend } from "./types";

const isAiSearch = (binding: unknown): binding is AiSearchBinding =>
  typeof binding === "object" && binding !== null && "search" in binding && "get" in binding;

/** Cloudflare AI Search with its binding and token id, or null when either is missing. Tests replace this function (tests/support/stores.ts). */
export async function cloudBackend(): Promise<SearchBackend | null> {
  const tokenId = env.AI_SEARCH_TOKEN_ID;
  if (!tokenId) return null;
  const binding = await workerBinding("AI_SEARCH");
  return isAiSearch(binding) ? cloudflareBackend(binding, { tokenId }) : null;
}
