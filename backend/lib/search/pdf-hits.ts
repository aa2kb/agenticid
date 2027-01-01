import { driveNodes, searchPdfs } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import { sectionKey } from "./pdf-sections";
import type { PdfRange } from "./pdf-sections";
import { excerpt } from "./text";
import type { RawHit } from "./types";

export const sectionNode = (key: string): string | undefined =>
  /^pdf-text-v1\/(nd_[a-f0-9]{32})\/[1-9]\d{0,3}-[1-9]\d{0,3}\.txt$/.exec(key)?.[1];

/** Never trust a parsed key by itself. Match only a published range of the original immutable node in this workspace and drive. */
export async function verifiedSections(
  workspace: string,
  hits: RawHit[],
): Promise<Map<string, { driveId: string; range: PdfRange }>> {
  const ids = [...new Set(hits.flatMap((hit) => sectionNode(hit.key) ?? []))];
  const requested = new Set(hits.map((hit) => hit.key));
  const valid = new Map<string, { driveId: string; range: PdfRange }>();
  for (let i = 0; i < ids.length; i += 80) {
    const rows = await db
      .select({ pdf: searchPdfs, objectKey: driveNodes.objectKey })
      .from(searchPdfs)
      .innerJoin(
        driveNodes,
        and(
          eq(driveNodes.id, searchPdfs.nodeId),
          eq(driveNodes.driveId, searchPdfs.driveId),
          eq(driveNodes.workspaceId, searchPdfs.workspaceId),
        ),
      )
      .where(
        and(
          eq(searchPdfs.workspaceId, workspace),
          eq(searchPdfs.status, "ready"),
          eq(driveNodes.contentType, "application/pdf"),
          eq(driveNodes.kind, "file"),
          inArray(searchPdfs.nodeId, ids.slice(i, i + 80)),
        ),
      );
    for (const { pdf, objectKey } of rows) {
      if (objectKey !== `nodes/${pdf.nodeId}`) continue;
      for (const range of pdf.ranges) {
        const key = sectionKey(pdf.nodeId, range);
        if (requested.has(key)) valid.set(key, { driveId: pdf.driveId, range });
      }
    }
  }
  return valid;
}

/** A chunk may start mid-page. Only narrow the citation when the excerpt has a known, in-range marker. */
export function pagePassage(range: PdfRange, text: string, query: string): string {
  const markers = [...text.matchAll(/\[\[page (\d+)\]\]/gi)];
  const passages = markers.map((marker, i) => ({
    page: Number(marker[1]),
    body: text.slice(marker.index + marker[0].length, markers[i + 1]?.index).trim(),
  }));
  const lead = text.slice(0, markers[0]?.index).trim();
  if (
    passages.every(
      ({ page }, i) =>
        page >= range.first && page <= range.last && (!i || page > passages[i - 1]!.page),
    )
  ) {
    const word = query.toLowerCase();
    const exact = passages.find((p) => p.body.toLowerCase().includes(word));
    const match = exact ?? (!lead && passages.length === 1 ? passages[0] : undefined);
    if (match?.body) return `Page ${match.page} · ${excerpt(match.body, query)}`;
  }
  const label =
    range.first === range.last ? `Page ${range.first}` : `Pages ${range.first}–${range.last}`;
  return `${label} · ${excerpt(text.replaceAll(/\[\[page \d+\]\]/gi, " "), query)}`;
}
