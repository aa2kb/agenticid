import { describe, expect, it } from "vitest";
import { baseName, canWrite, cleanName, extensionOf, formatBytes, formatModified, previewKind, roleLabel, sortNodes, typeLabel } from "./format";
import type { DriveNode } from "./types";

const node = (name: string, kind: "file" | "folder" = "file", extra: Partial<DriveNode> = {}) => ({ id: name, name, kind, ...extra }) as DriveNode;

describe("formatBytes", () => {
  it("is empty for no size", () => expect(formatBytes(null)).toBe(""));
  it("scales the unit and the decimals", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(25 * 1024 * 1024)).toBe("25 MB");
  });
});

describe("names", () => {
  it("splits a name into base and extension", () => {
    expect(extensionOf("Report.final.PDF")).toBe("pdf");
    expect(baseName("Report.final.pdf")).toBe("Report.final");
    expect(extensionOf("README")).toBe("");
    expect(extensionOf(".env")).toBe("");
    expect(baseName(".env")).toBe(".env");
  });

  it("cleans a typed name", () => {
    expect(cleanName("  Plans  ")).toBe("Plans");
    expect(cleanName("   ")).toBe("");
  });

  it("describes a type", () => {
    expect(typeLabel(node("a", "folder"))).toBe("Folder");
    expect(typeLabel(node("notes.md", "file", { contentType: "text/markdown" }))).toMatch(/\S/);
  });
});

describe("previewKind", () => {
  it("covers what the server previews inline", () => {
    expect(previewKind("image/png")).toBe("image");
    expect(previewKind("image/jpeg")).toBe("image");
    expect(previewKind("audio/mpeg")).toBe("audio");
    expect(previewKind("text/markdown")).toBe("markdown");
    expect(previewKind("text/plain")).toBe("text");
    expect(previewKind("text/csv")).toBe("text");
  });
  it("has none for the rest, so the window offers a download", () => {
    expect(previewKind("application/pdf")).toBeNull();
    expect(previewKind("image/svg+xml")).toBeNull();
    expect(previewKind(null)).toBeNull();
  });
});

describe("formatModified", () => {
  const now = new Date("2026-12-09T15:00:00");
  it("reads naturally", () => {
    expect(formatModified("2026-12-09T09:05:00", now)).toBe("Today 09:05");
    expect(formatModified("2026-12-08T09:05:00", now)).toBe("Yesterday");
    expect(formatModified("2026-12-01T09:05:00", now)).toBe("1 Dec");
    expect(formatModified("2025-12-01T09:05:00", now)).toBe("1 Dec 2025");
  });
});

describe("sortNodes", () => {
  it("puts folders first, then names in natural order regardless of case", () => {
    const sorted = sortNodes([node("b.txt"), node("File 10.txt"), node("file 2.txt"), node("Zeta", "folder"), node("alpha", "folder")]);
    expect(sorted.map((n) => n.name)).toEqual(["alpha", "Zeta", "b.txt", "file 2.txt", "File 10.txt"]);
  });
});

describe("roles", () => {
  it("labels roles and says who can write", () => {
    expect(roleLabel("owner")).toBe("Owner");
    expect(roleLabel("editor")).toBe("Editor");
    expect(roleLabel("viewer")).toBe("Viewer");
    expect(canWrite({ role: "viewer" } as never)).toBe(false);
    expect(canWrite({ role: "editor" } as never)).toBe(true);
    expect(canWrite({ role: "owner" } as never)).toBe(true);
  });
});
