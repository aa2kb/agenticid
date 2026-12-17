import { beforeAll, describe, expect, it } from "vitest";
import { installSampleItems } from "@/lib/items/sample";
import { installSampleSearch } from "@/lib/search/sample";

const get = async (path: string) => {
  const response = await fetch(path);
  return { status: response.status, body: (await response.json()) as any };
};

describe("search design preview (sample data answered in the browser)", () => {
  beforeAll(() => {
    installSampleItems();
    installSampleSearch();
  });

  it("pages through a broad search with a cursor", async () => {
    const first = await get("/api/search?query=delivery&limit=20");
    expect(first.status).toBe(200);
    expect(first.body.results).toHaveLength(20);
    expect(first.body.next).toBeTruthy();
    const second = await get(`/api/search?query=delivery&limit=20&cursor=${first.body.next}`);
    expect(second.body.results.length).toBeGreaterThan(0);
    const refs = [...first.body.results, ...second.body.results].map((r: any) => r.ref);
    expect(new Set(refs).size).toBe(refs.length);
  });

  it("matches by meaning and narrows to a scope", async () => {
    const meaning = await get("/api/search?query=supplier%20payment");
    expect(meaning.body.results.map((r: any) => r.ref)).toContain("file/fl_brief");
    const tasks = await get("/api/search?query=delivery&scope=tasks");
    expect(tasks.body.scope.label).toBe("Tasks");
    expect(tasks.body.results.map((r: any) => r.ref)).toEqual(["task/tk_carrier"]);
  });

  it("answers an unknown or hidden place the same way", async () => {
    expect((await get("/api/search?query=delivery&scope=folder/fo_hidden")).status).toBe(404);
    expect((await get("/api/search?query=delivery&scope=nonsense")).body.error.code).toBe("scope_not_found");
    expect((await get("/api/search?query=%20")).status).toBe(400);
  });

  it("opens every result in the preview item page", async () => {
    const found = await get("/api/search?query=delivery&limit=50");
    for (const result of found.body.results) expect((await get(`/api/items/resolve?ref=${result.ref}`)).status).toBe(200);
    const others = await get("/api/search?query=carrier");
    for (const result of others.body.results) expect((await get(`/api/items/resolve?ref=${result.ref}`)).status).toBe(200);
  });
});
