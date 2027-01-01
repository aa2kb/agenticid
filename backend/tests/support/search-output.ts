import { z } from "@hono/zod-openapi";

import { searchPageSchema } from "@/server/search/schemas";

import { api } from "./teams-world";
import type { Person } from "./teams-world";

type ResponseBody = { readonly data: unknown };
type SearchPage = z.output<typeof searchPageSchema>;
type SearchResponse = { data: SearchPage; status: number; ok: boolean; code: string | null };

function required<Value>(value: Value | undefined | null): Value {
  if (value === undefined || value === null) throw new Error("Missing expected search fixture");
  return value;
}

// Leave additional properties intact for parity and privacy checks.
function page(body: unknown): SearchPage {
  if (!isPage(body)) throw new Error("Invalid search page");
  return body;
}

function isPage(body: unknown): body is SearchPage {
  return searchPageSchema.safeParse(body).success;
}

function querySearch(who: Person, query: string, extra = ""): ReturnType<typeof api> {
  return api(who, "GET", `/v1/search?query=${encodeURIComponent(query)}${extra}`);
}

async function findMatches(who: Person, query: string, extra = ""): Promise<SearchResponse> {
  const response = await querySearch(who, query, extra);
  return { ...response, data: page(response.data) };
}

async function privateDrive(who: Person): Promise<string> {
  const response: ResponseBody = await api(who, "GET", "/v1/drives");
  const { drives } = z
    .object({ drives: z.array(z.object({ id: z.string(), kind: z.string() })) })
    .parse(response.data);
  return required(drives.find((drive) => drive.kind === "private")).id;
}

function resourceId(response: ResponseBody, kind: string): string {
  return (
    z.object({ [kind]: z.object({ id: z.string() }) }).parse(response.data)[kind]?.id ??
    missingResource(kind)
  );
}

function missingResource(kind: string): never {
  throw new Error(`Missing ${kind} in response`);
}

function mcpResult(body: unknown): {
  isError?: boolean | undefined;
  structuredContent?: unknown;
  content: { text: string }[];
} {
  return z
    .object({
      result: z.object({
        isError: z.boolean().optional(),
        structuredContent: z.unknown().optional(),
        content: z.array(z.object({ text: z.string() })),
      }),
    })
    .parse(body).result;
}

function profile({ data }: ResponseBody): number {
  return z.object({ counts: z.object({ searches: z.number() }) }).parse(data).counts.searches;
}

function feed({ data }: ResponseBody): { type: string }[] {
  return z.object({ events: z.array(z.looseObject({ type: z.string() })) }).parse(data).events;
}

/** Validate search responses and identifiers consumed by the integration scenarios. */
export const searchOutput = {
  required,
  page,
  querySearch,
  findMatches,
  privateDrive,
  resourceId,
  mcpResult,
  profile,
  feed,
} as const;
