import { useEffect, useRef } from "react";
import { GridFrame, type Columns } from "@/components/console/grid-frame";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { contentUrl, driveApi } from "@/lib/drive/api";
import { baseName, extensionOf, formatBytes, formatModified, previewKind, roleLabel, sortNodes, typeLabel } from "@/lib/drive/format";
import type { Drive, DriveNode } from "@/lib/drive/types";
import { UserCircleIcon as UsersIcon } from "@/components/icons";
import { FileIcon } from "./file-icon";
import { Picture } from "./picture";
import { useLoad } from "./use-load";

/** Big images are not worth a thumbnail in a tile. */
const THUMBNAIL_MAX = 2 * 1024 * 1024;

type Context = { agent: string; driveId: string };

function Thumb({ node, agent, driveId }: { node: DriveNode } & Context) {
  const icon = <FileIcon node={node} className="size-10" />;
  if (previewKind(node.contentType) === "image" && (node.size ?? 0) <= THUMBNAIL_MAX)
    return <Picture src={contentUrl(agent, driveId, node.id)} alt="" fallback={icon} />;
  return icon;
}

/** Large icons or image thumbnails, with the name and the extension only. */
export function GridView({ items, agent, driveId, onOpen }: { items: DriveNode[]; onOpen: (node: DriveNode) => void } & Context) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2 p-3 sm:p-4">
      {sortNodes(items).map((node) => (
        <Button key={node.id} variant="ghost" className="h-auto min-w-0 flex-col gap-2 p-2" onClick={() => onOpen(node)} title={node.name}>
          <span className="flex h-20 w-full items-center justify-center overflow-hidden">
            <Thumb node={node} agent={agent} driveId={driveId} />
          </span>
          <span className="w-full min-w-0 text-center text-xs leading-tight">
            <span className="block truncate font-medium">{node.kind === "folder" ? node.name : baseName(node.name)}</span>
            <span className="block truncate text-muted-foreground">{node.kind === "folder" ? "Folder" : extensionOf(node.name) || "File"}</span>
          </span>
        </Button>
      ))}
    </div>
  );
}

const CLIP = { cellClassName: "truncate" };

const nodeColumns = (onOpen: (node: DriveNode) => void): Columns<DriveNode> => [
  {
    id: "name",
    header: "Name",
    size: 320,
    meta: CLIP,
    cell: ({ row }) => (
      <Button variant="ghost" size="sm" className="max-w-full justify-start" onClick={() => onOpen(row.original)} title={row.original.name}>
        <FileIcon node={row.original} className="size-4" />
        <span className="truncate">{row.original.name}</span>
      </Button>
    ),
  },
  { id: "type", header: "Type", size: 90, cell: ({ row }) => typeLabel(row.original) },
  { id: "modified", header: "Modified", size: 150, cell: ({ row }) => formatModified(row.original.updatedAt) },
  { id: "size", header: "Size", size: 90, cell: ({ row }) => formatBytes(row.original.size) || "—" },
];

export function ListView({ items, onOpen }: { items: DriveNode[]; onOpen: (node: DriveNode) => void }) {
  return (
    <div className="p-3 sm:p-4">
      <GridFrame columns={nodeColumns(onOpen)} data={sortNodes(items)} emptyMessage="Nothing here" />
    </div>
  );
}

const ROLE_VARIANT = { owner: "primary-light", editor: "info-light", viewer: "secondary" } as const;

/** The access an agent has, as a badge. */
export function RoleBadge({ role }: { role: Drive["role"] }) {
  return (
    <Badge variant={ROLE_VARIANT[role]} size="sm">
      {roleLabel(role)}
    </Badge>
  );
}

/** Shared Drives: a tile per drive, with the agent's access (also the owner). */
export function DirectoryGrid({ drives, onOpen }: { drives: Drive[]; onOpen: (drive: Drive) => void }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-2 p-3 sm:p-4">
      {drives.map((drive) => (
        <Button key={drive.id} variant="ghost" className="h-auto min-w-0 flex-col gap-2 p-3" onClick={() => onOpen(drive)} title={drive.name}>
          <UsersIcon className="size-10" />
          <span className="w-full min-w-0 text-center text-xs leading-tight">
            <span className="block truncate font-medium">{drive.name}</span>
            <span className="block truncate text-muted-foreground">{roleLabel(drive.role)}</span>
          </span>
        </Button>
      ))}
    </div>
  );
}

const driveColumns = (onOpen: (drive: Drive) => void): Columns<Drive> => [
  {
    id: "name",
    header: "Name",
    size: 300,
    meta: CLIP,
    cell: ({ row }) => (
      <Button variant="ghost" size="sm" className="max-w-full justify-start" onClick={() => onOpen(row.original)} title={row.original.name}>
        <UsersIcon className="size-4" />
        <span className="truncate">{row.original.name}</span>
      </Button>
    ),
  },
  { id: "owner", header: "Owner", size: 160, meta: CLIP, cell: ({ row }) => row.original.owner.name },
  { id: "access", header: "Your access", size: 120, cell: ({ row }) => <RoleBadge role={row.original.role} /> },
  { id: "modified", header: "Modified", size: 150, cell: ({ row }) => formatModified(row.original.updatedAt) },
];

export function DirectoryList({ drives, onOpen }: { drives: Drive[]; onOpen: (drive: Drive) => void }) {
  return (
    <div className="p-3 sm:p-4">
      <GridFrame columns={driveColumns(onOpen)} data={drives} emptyMessage="No shared drives" />
    </div>
  );
}

type ColumnProps = {
  /** The folders from the top down to the open one (listing.path). */
  path: DriveNode[];
  /** What the open folder holds, already filtered by the search. */
  items: DriveNode[];
  selectedId: string | null;
  version: number;
  onSelect: (node: DriveNode) => void;
  onPreview: (node: DriveNode) => void;
} & Context;

function Column({ nodes, selectedId, onSelect }: { nodes: DriveNode[]; selectedId: string | null; onSelect: (node: DriveNode) => void }) {
  return (
    <div className="flex w-56 shrink-0 flex-col gap-0.5 overflow-y-auto p-2">
      {nodes.length === 0 && <p className="px-2 py-1 text-xs text-muted-foreground">Empty</p>}
      {sortNodes(nodes).map((node) => (
        <Button
          key={node.id}
          variant={node.id === selectedId ? "secondary" : "ghost"}
          size="sm"
          className="w-full justify-start"
          aria-current={node.id === selectedId ? "true" : undefined}
          onClick={() => onSelect(node)}
          title={node.name}
        >
          <FileIcon node={node} className="size-4" />
          <span className="truncate">{node.name}</span>
        </Button>
      ))}
    </div>
  );
}

/** An ancestor's column: its folders and files, read on their own. */
function AncestorColumn({ agent, driveId, parent, selectedId, version, onSelect }: { parent: string | null; selectedId: string | null; version: number; onSelect: (node: DriveNode) => void } & Context) {
  const [state] = useLoad(`${agent}:${driveId}:${parent}:${version}`, (signal) => driveApi.nodes(agent, driveId, { parent }, signal));
  if (state.status === "loading") return <Skeleton className="m-2 h-32 w-52 shrink-0" />;
  if (state.status === "error") return <p className="w-52 shrink-0 p-3 text-xs text-muted-foreground">{state.message}</p>;
  return <Column nodes={state.data.items} selectedId={selectedId} onSelect={onSelect} />;
}

function Detail({ node, agent, driveId, onPreview }: { node: DriveNode; onPreview: (node: DriveNode) => void } & Context) {
  const rows: [string, string][] = [
    ["Type", typeLabel(node)],
    ["Size", formatBytes(node.size) || "—"],
    ["Modified", formatModified(node.updatedAt)],
  ];
  return (
    <div className="flex w-72 shrink-0 flex-col gap-3 p-4">
      <div className="flex h-28 items-center justify-center overflow-hidden">
        <Thumb node={node} agent={agent} driveId={driveId} />
      </div>
      <p className="text-sm font-medium break-words">{node.name}</p>
      <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <span className="text-muted-foreground">{label}</span>
            <span>{value}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {previewKind(node.contentType) && (
          <Button variant="outline" size="sm" onClick={() => onPreview(node)}>
            Preview
          </Button>
        )}
        <Button size="sm" onClick={() => window.location.assign(contentUrl(agent, driveId, node.id, true))}>
          Download
        </Button>
      </div>
    </div>
  );
}

/** Stacked columns, one per folder on the way down, and the selected file's details at the end. */
export function ColumnView({ path, items, selectedId, version, onSelect, onPreview, agent, driveId }: ColumnProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const selected = items.find((n) => n.id === selectedId && n.kind === "file") ?? null;
  const depth = path.length;
  useEffect(() => {
    const node = scroller.current;
    if (node) node.scrollLeft = node.scrollWidth;
  }, [depth, selected?.id]);
  return (
    <div ref={scroller} className="flex min-h-0 flex-1 overflow-x-auto">
      {path.map((folder, index) => (
        <div key={folder.id} className="flex shrink-0">
          <AncestorColumn
            agent={agent}
            driveId={driveId}
            parent={index === 0 ? null : path[index - 1].id}
            selectedId={folder.id}
            version={version}
            onSelect={onSelect}
          />
          <Separator orientation="vertical" />
        </div>
      ))}
      <Column nodes={items} selectedId={selectedId} onSelect={onSelect} />
      {selected && (
        <>
          <Separator orientation="vertical" />
          <Detail node={selected} agent={agent} driveId={driveId} onPreview={onPreview} />
        </>
      )}
    </div>
  );
}
