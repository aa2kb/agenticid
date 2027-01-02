/** The physical bucket name: lossless, R2-compatible, derived only from the two immutable ids. */
import { describe, expect, it } from "vitest";

import { base32 } from "@/server/drive/base32";
import { bytesUuid } from "@/server/drive/bytes-uuid";
import { cleanName } from "@/server/drive/clean-name";
import { contentTypeFor } from "@/server/drive/content-type-for";
import { idsFromPhysicalName } from "@/server/drive/ids-from-physical-name";
import { logicalKey } from "@/server/drive/logical-key";
import { physicalBucketName } from "@/server/drive/physical-bucket-name";
import { unbase32 } from "@/server/drive/unbase32";
import { uuidBytes } from "@/server/drive/uuid-bytes";

const TEAM = "0b1c2d3e-4f50-4162-8374-95a6b7c8d9e0";
const BUCKET = "f0e1d2c3-b4a5-4968-9788-796a5b4c3d2e";

describe("bucket names", () => {
  it("keeps the logical key with an underscore and encodes the same ids for R2", () => {
    expect(logicalKey(TEAM, BUCKET)).toBe(`${TEAM}_${BUCKET}`);
    const name = physicalBucketName(TEAM, BUCKET);
    expect(name).toMatch(/^[a-z2-7]{26}-[a-z2-7]{26}$/);
    expect(name).toHaveLength(53);
    expect(name).not.toContain("_");
  });

  it("is lossless: both UUIDs come back from the name", () => {
    expect(idsFromPhysicalName(physicalBucketName(TEAM, BUCKET))).toEqual({
      teamUuid: TEAM,
      bucketUuid: BUCKET,
    });
    for (let i = 0; i < 200; i++) {
      const ids = { teamUuid: crypto.randomUUID(), bucketUuid: crypto.randomUUID() };
      const name = physicalBucketName(ids.teamUuid, ids.bucketUuid);
      expect(idsFromPhysicalName(name)).toEqual(ids);
    }
  });

  it("is different for different ids and stays inside R2's rules (3 to 63 characters, no edge hyphen)", () => {
    const names = new Set(
      Array.from({ length: 500 }, () =>
        physicalBucketName(crypto.randomUUID(), crypto.randomUUID()),
      ),
    );
    expect(names.size).toBe(500);
    for (const name of names) expect(name).toMatch(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/);
  });

  it("encodes bytes as RFC 4648 Base32 without padding", () => {
    expect(base32(new TextEncoder().encode("foobar"))).toBe("mzxw6ytboi");
    expect(new TextDecoder().decode(unbase32("mzxw6ytboi"))).toBe("foobar");
    expect(bytesUuid(uuidBytes(TEAM))).toBe(TEAM);
  });
});

describe("names and types", () => {
  it("accepts ordinary names and keeps a lower-case key for uniqueness", () => {
    expect(cleanName("  Report.PDF ")).toEqual({ ok: true, name: "Report.PDF", key: "report.pdf" });
  });

  it("refuses slashes, control characters, dots, blanks and long names", () => {
    for (const bad of ["a/b", String.raw`a\b`, "x\u0000y", ".", "..", "   ", "x".repeat(256)]) {
      expect(cleanName(bad).ok).toBe(false);
    }
  });

  it("decides the served type from the extension", () => {
    expect(contentTypeFor("a.PNG")).toBe("image/png");
    expect(contentTypeFor("a.jpeg")).toBe("image/jpeg");
    expect(contentTypeFor("notes.md")).toBe("text/markdown");
    expect(contentTypeFor("song.mp3")).toBe("audio/mpeg");
    expect(contentTypeFor("page.html")).toBe("application/octet-stream");
    expect(contentTypeFor("noext")).toBe("application/octet-stream");
  });
});
