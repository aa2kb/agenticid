import { expect } from "vitest";

import type { Cast } from "./cast";

type Normalize = (value: unknown, key?: string) => unknown;

type Replace = (text: string) => string;

function replacements({ owner, member, stranger, world }: Cast): Replace {
  const names = new Map<string, string>([
    [owner.id, "<owner>"],
    [member.id, "<member>"],
    [stranger.id, "<stranger>"],
  ]);
  const seen = new Map<string, string>();

  const alias = (id: string): string => {
    const known = seen.get(id);
    if (known !== undefined) return known;
    const label = `<${seen.size + 1}>`;
    seen.set(id, label);
    return label;
  };
  return (text: string): string => {
    let result = text;
    for (const [id, part] of names) result = result.replaceAll(id, part);
    return result
      .replaceAll(world.suffix, "W")
      .replaceAll(
        /\b(?:rp|rg|rt|rv|ag|us|tm)_[A-Za-z0-9_-]{8,}\b|\b[0-9a-f]{40}\b|ia_git_[A-Za-z0-9_-]+|…[A-Za-z0-9_-]{4}\b/g,
        alias,
      );
  };
}

function scalar(value: unknown, key: string, stable: Replace): unknown {
  if (value === null) return null;
  if (/(At|^at)$/.test(key)) return "<time>";
  if (key === "type" || key === "subjectType") {
    return value === "user" || value === "agent" ? "identity" : value;
  }
  if (key === "prefix") return "<prefix>";
  return typeof value === "string" ? stable(value) : value;
}

/** Normalize generated identifiers and timestamps once per run, retaining all other fields. */
export function normalizeReply(actors: Cast): Normalize {
  const stable = replacements(actors);
  const { owner } = actors;
  const walk = (value: unknown, key = ""): unknown => {
    if (key === "avatar") {
      if (owner.type === "agent") {
        expect(value).toMatchObject({ shape: "cloud", eyes: "round", color: "blue" });
      } else expect(value).toBeNull();
      return "<avatar>";
    }
    if (Array.isArray(value)) {
      // Events of the same millisecond have no fixed order.
      const items = value.map((item: unknown) => walk(item, key));
      return key === "events" || key === "tokens"
        ? items.toSorted((first, second) =>
            JSON.stringify(first).localeCompare(JSON.stringify(second)),
          )
        : items;
    }
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).map(([name, child]) => [name, walk(child, name)]),
      );
    }

    return scalar(value, key, stable);
  };
  return walk;
}
