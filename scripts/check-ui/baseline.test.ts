import { describe, expect, it } from "vitest";
import { compareWithBaseline, findingKey, growth, initialBaseline, shrinkBaseline, total } from "./baseline.ts";
import type { Violation } from "./rules.ts";

const v = (file: string, message: string, line = 1): Violation => ({ file, line, message });
const svg = (line: number) => v("src/components/icons/plus.tsx", "<svg> in our code", line);
const bg = v("src/pages/home.tsx", "visual class bg-red-500");
const source = v("components.json", "unapproved registry @xyflow");

describe("UI baseline", () => {
  it("counts baselineable findings per file and message, never components.json or ui-registry.json", () => {
    const b = initialBaseline([svg(3), svg(9), bg, source]);
    expect(b.findings).toEqual({ [findingKey(svg(0))]: 2, [findingKey(bg)]: 1 });
    expect(total(b)).toBe(3);
  });

  it("passes known findings, wherever their line moves", () => {
    const b = initialBaseline([svg(3), svg(9)]);
    expect(compareWithBaseline([svg(4), svg(12)], b)).toEqual({ failing: [], stale: [], known: 2 });
  });

  it("fails new findings: a new key, more of a known key, and source findings", () => {
    const b = initialBaseline([svg(3), bg, source]);
    const { failing } = compareWithBaseline([svg(3), svg(5), bg, v("src/new.tsx", "<button> in our code"), source], b);
    expect(failing.map((f) => `${f.file}:${f.line}`)).toEqual([
      "src/components/icons/plus.tsx:3",
      "src/components/icons/plus.tsx:5",
      "src/new.tsx:1",
      "components.json:1",
    ]);
  });

  it("reports entries that can shrink after a fix", () => {
    const b = initialBaseline([svg(3), svg(9), bg]);
    expect(compareWithBaseline([svg(3)], b).stale).toEqual([
      { key: findingKey(svg(0)), allowed: 2, found: 1 },
      { key: findingKey(bg), allowed: 1, found: 0 },
    ]);
  });

  it("shrinks only: lowers counts, drops fixed entries, never adds or raises", () => {
    const b = initialBaseline([svg(3), svg(9), bg]);
    const shrunk = shrinkBaseline(b, [svg(3), svg(4), svg(5), v("src/new.tsx", "<button> in our code")]);
    expect(shrunk.findings).toEqual({ [findingKey(svg(0))]: 2 });
    expect(shrinkBaseline(shrunk, [svg(1)]).findings).toEqual({ [findingKey(svg(0))]: 1 });
  });

  it("detects growth against the base branch", () => {
    const base = initialBaseline([svg(3)]);
    const grown = { findings: { [findingKey(svg(0))]: 2, [findingKey(bg)]: 1 } };
    expect(growth(base, grown)).toEqual([
      { key: findingKey(svg(0)), allowed: 1, found: 2 },
      { key: findingKey(bg), allowed: 0, found: 1 },
    ]);
    expect(growth(base, shrinkBaseline(base, []))).toEqual([]);
  });
});
