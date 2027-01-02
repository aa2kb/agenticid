import type { ItemKind } from "@/lib/items/item-kinds";
import type { ItemRef } from "@/lib/items/item-ref";
import { parseRef } from "@/lib/items/parse-ref";

import { ApiProblemError } from "../api/problem";
import type { ItemContext } from "../items/context";
import { isMissing } from "../items/is-missing";
import type { ResolvedItem } from "../items/item";
import { resolveItem } from "../items/resolve";
import type { Scope } from "./scope";

const LOCATION_KINDS: ReadonlySet<ItemKind> = new Set<ItemKind>([
  "drive",
  "folder",
  "database",
  "table",
  "list",
  "calendar",
  "inbox",
]);

function locationRef(value: string): ItemRef {
  const ref = parseRef(value);
  if (!ref) {
    throw new ApiProblemError(
      400,
      "invalid_scope",
      "The scope is all, an area (drive, inbox, databases, tasks, calendar, agents) or the link of a drive, folder, database, table, task list, calendar or inbox",
    );
  }
  if (!LOCATION_KINDS.has(ref.kind)) {
    throw new ApiProblemError(
      400,
      "invalid_scope",
      "Search inside a drive, folder, database, table, task list, calendar or inbox",
    );
  }
  return ref;
}

async function openLocation(ctx: ItemContext, ref: ItemRef): Promise<ResolvedItem> {
  try {
    return await resolveItem(ctx, ref);
  } catch (error) {
    if (!isMissing(error)) throw error;
    throw new ApiProblemError(404, "scope_not_found", "That location was not found");
  }
}

/** The id of the drive or database a location is, or lives in. */
function containerId(found: ResolvedItem, kind: "drive" | "database"): string | undefined {
  if (found.kind === kind) return found.id;
  const prefix = `${kind}/`;
  return found.breadcrumbs
    .find((crumb) => crumb.ref?.startsWith(prefix))
    ?.ref?.slice(prefix.length);
}

function recordKind(kind: ItemKind): string {
  if (kind === "list") return "task";
  return kind === "calendar" ? "event" : "message";
}

/** The scope of one place, named by its ref or link. A place the asker cannot open and one that does not exist give the same 404. */
export async function locationScope(ctx: ItemContext, value: string): Promise<Scope> {
  const found = await openLocation(ctx, locationRef(value));
  const scope = {
    value: found.ref,
    label: found.title,
    drive: false,
    records: false,
    tables: false,
    inside: found.ref,
    kinds: null,
    recordKinds: null,
  };
  if (found.kind === "drive" || found.kind === "folder") {
    return { ...scope, drive: true, driveId: containerId(found, "drive") };
  }
  if (found.kind === "database" || found.kind === "table") {
    return {
      ...scope,
      tables: true,
      databaseId: containerId(found, "database"),
      tableKey: found.kind === "table" ? found.id : undefined,
    };
  }
  return { ...scope, records: true, recordKinds: [recordKind(found.kind)] };
}
