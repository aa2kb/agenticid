import { itemRef } from "@/lib/items/item-ref";

import { notFound } from "../../api/not-found";
import { can } from "../../drive/access";
import { nodeWithDrive } from "../../drive/node-with-drive";
import { agentSlug } from "../agent-slug";
import { AREA_CRUMBS } from "../area-crumbs";
import type { ItemContext } from "../context";
import { foldersAbove } from "../folders-above";
import type { Detail, KindItem } from "../item";
import { itemCrumb } from "../item-crumb";
import { loadNode } from "../load-node";
import { queryText } from "../query-text";
import { utcMinute } from "../utc-minute";
import { viaAgents } from "../via-agents";

type Opened = Awaited<ReturnType<typeof nodeWithDrive>>;

const fileDetails = ({ contentType, size }: Opened["n"]): Detail[] => [
  { label: "Type", value: contentType === null || contentType === "" ? "Unknown" : contentType },
  { label: "Size", value: `${size ?? 0} bytes` },
];

/** A folder or a file of a drive. */
export async function nodeItem(
  ctx: ItemContext,
  kind: "folder" | "file",
  id: string,
): Promise<KindItem> {
  const stored = await loadNode(ctx.workspaceId, id);
  if (stored.kind !== kind) throw notFound();
  // The asker must open the drive and the node first; only then are the folders above named.
  const { value: opened, agentId } = await viaAgents(ctx, async (who) =>
    nodeWithDrive(who, stored.driveId, id),
  );
  const { d: drive, n: node } = opened;
  const agent = await agentSlug(ctx.workspaceId, agentId);
  const above = await foldersAbove(ctx.workspaceId, stored);
  const driveCrumb = itemCrumb(drive.name, itemRef("drive", drive.id));
  const folders = above.map((folder) => itemCrumb(folder.name, itemRef("folder", folder.id)));
  const parent = folders.at(-1) ?? driveCrumb;
  return {
    title: node.name,
    subtitle: `${kind === "folder" ? "Folder" : "File"} in ${parent.label}`,
    area: "drive",
    nativePath: `/drive${queryText({ agent })}`,
    parent,
    breadcrumbs: [AREA_CRUMBS.drive, driveCrumb, ...folders],
    details: [
      ...(kind === "file" ? fileDetails(node) : []),
      { label: "Drive", value: drive.name },
      { label: "Added by", value: node.createdBy },
      { label: "Updated", value: utcMinute(node.updatedAt) },
    ],
    chips: [{ label: "drive", value: drive.name }],
    comment: can.write(drive.role),
  };
}
