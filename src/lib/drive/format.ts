/** Names, sizes and dates as the Drive screen shows them. Pure, so they are tested without a browser. */
import type { Drive, DriveNode, DriveRole } from "./types";

const UNITS = ["B", "KB", "MB", "GB"] as const;

/** 0 B, 1.5 KB, 25 MB: one decimal below 10, none from 10 up. */
export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return "";
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const text = unit === 0 || value >= 10 ? Math.round(value).toString() : value.toFixed(1).replace(/\.0$/, "");
  return `${text} ${UNITS[unit]}`;
}

/** The part after the last dot, lower case; "" for no extension or a leading-dot name. */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 && dot < name.length - 1 ? name.slice(dot + 1).toLowerCase() : "";
}

/** "report.md" → "report" (grid tiles show the name and the extension apart). */
export function baseName(name: string): string {
  const ext = extensionOf(name);
  return ext ? name.slice(0, name.length - ext.length - 1) : name;
}

export function typeLabel(node: Pick<DriveNode, "kind" | "name">): string {
  if (node.kind === "folder") return "Folder";
  const ext = extensionOf(node.name);
  return ext ? ext.toUpperCase() : "File";
}

export type PreviewKind = "image" | "audio" | "markdown" | "text" | null;

/** What the content endpoint serves inline (src/server/drive/names.ts previewKind); everything else downloads. */
export function previewKind(contentType: string | null | undefined): PreviewKind {
  if (!contentType) return null;
  if (contentType === "image/png" || contentType === "image/jpeg") return "image";
  if (contentType.startsWith("audio/")) return "audio";
  if (contentType === "text/markdown") return "markdown";
  if (contentType === "text/plain" || contentType === "text/csv") return "text";
  return null;
}

const toDate = (value: number | string) => new Date(value);

/** "Today 09:41", "Yesterday", "8 Dec", "8 Dec 2025": short, and dated by the reader's clock. */
export function formatModified(value: number | string, now: Date = new Date()): string {
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
  const apart = day(now) - day(date);
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (apart === 0) return `Today ${time}`;
  if (apart === 1) return "Yesterday";
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}

const ROLES: Record<DriveRole, string> = { owner: "Owner", editor: "Editor", viewer: "Viewer" };
export const roleLabel = (role: DriveRole) => ROLES[role];

export const canWrite = (drive: Pick<Drive, "role">) => drive.role === "owner" || drive.role === "editor";

/** Folders first, then names A to Z regardless of case. */
export function sortNodes(nodes: DriveNode[]): DriveNode[] {
  return [...nodes].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, "en", { sensitivity: "base", numeric: true }) : a.kind === "folder" ? -1 : 1));
}

/** The file name for an upload that would clash is the server's call (409); this only trims what a person typed. */
export const cleanName = (value: string) => value.trim().replace(/\s+/g, " ");
