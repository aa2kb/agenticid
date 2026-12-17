import { type DragEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ConsoleShell } from "@/components/console/console-shell";
import { EmptyState } from "@/components/console/empty-state";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useSidebar } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { driveApi, errorText, MAX_UPLOAD, uploadFile } from "@/lib/drive/api";
import { canWrite, roleLabel } from "@/lib/drive/format";
import type { Drive, DriveNode, Listing, Place } from "@/lib/drive/types";
import { useView } from "@/lib/drive/view";
import { windowStore } from "@/lib/drive/windows";
import type { Console } from "@/lib/console/types";
import { UploadUpIcon as CloudUploadIcon } from "@/components/icons";
import { FolderIcon } from "@/components/icons";
import { PlusIcon } from "@/components/icons";
import { UserCircleIcon as UsersIcon } from "@/components/icons";
import { ColumnView, DirectoryGrid, DirectoryList, GridView, ListView } from "./drive-views";
import { DriveSidebar } from "./drive-sidebar";
import { EmptyFolder } from "./empty-folder";
import { type Crumb, DriveToolbar } from "./drive-toolbar";
import { NewFolderDialog } from "./new-folder-dialog";
import { PreviewWindows } from "./preview-windows";
import { ShareDialog } from "./share-dialog";
import { UploadPanel, type Upload } from "./upload-panel";
import { useLoad } from "./use-load";

type Props = { console: Console; agent: string | null };

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

function Loading() {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3 p-4" aria-busy="true" aria-label="Loading files">
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-28 w-full" />
      ))}
    </div>
  );
}

function Problem({ title, message, retry, label = "Try again" }: { title: string; message?: string; retry: () => void; label?: string }) {
  return (
    <div className="p-3 sm:p-4">
      <Alert variant="destructive">
        <AlertTitle>{title}</AlertTitle>
        {message && <AlertDescription>{message}</AlertDescription>}
        <AlertAction>
          <Button variant="outline" size="sm" onClick={retry}>
            {label}
          </Button>
        </AlertAction>
      </Alert>
    </div>
  );
}

function Workspace({ console, initialAgent }: { console: Console; initialAgent: string }) {
  const { isMobile } = useSidebar();
  const [agent, setAgent] = useState(initialAgent);
  const [place, setPlace] = useState<Place | null>(null);
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [foldersOpen, setFoldersOpen] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialog, setDialog] = useState<"folder" | "drive" | "share" | null>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [dragging, setDragging] = useState(false);
  const [view, setView] = useView();
  const fileInput = useRef<HTMLInputElement>(null);
  const dq = useDebounced(q.trim(), 250);

  const [drives, reloadDrives] = useLoad(agent, (signal) => driveApi.list(agent, signal));
  const all = drives.status === "ready" ? drives.data : null;
  const mine = all?.find((d) => d.kind === "private") ?? null;
  const current: Place | null = place ?? (mine ? { kind: "drive", driveId: mine.id, folderId: null } : null);
  const drive: Drive | null = current?.kind === "drive" ? (all?.find((d) => d.id === current.driveId) ?? null) : null;
  const folderId = current?.kind === "drive" ? current.folderId : null;
  const ready = drive?.storage === "ready";

  const listKey = drive && ready ? `${agent}:${drive.id}:${folderId}:${dq}:${version}` : null;
  const listId = drive?.id ?? "";
  const [listed, reloadListing] = useLoad<Listing>(listKey, (signal) => driveApi.nodes(agent, listId, { parent: folderId, q: dq }, signal));
  const [more, setMore] = useState<{ base: Listing; items: DriveNode[]; next: string | null } | null>(null);
  const listing = listed.status === "ready" ? listed.data : null;
  const items = useMemo(() => (listing ? [...listing.items, ...(more && more.base === listing ? more.items : [])] : []), [listing, more]);
  const next = listing ? (more && more.base === listing ? more.next : listing.next) : null;

  const bump = useCallback(() => setVersion((n) => n + 1), []);

  const go = useCallback((driveId: string, folder: string | null, select: string | null = null) => {
    setPlace({ kind: "drive", driveId, folderId: folder });
    setQ("");
    setSelectedId(select);
    setSheetOpen(false);
  }, []);
  const goDirectory = () => {
    setPlace({ kind: "directory" });
    setQ("");
    setSelectedId(null);
    setSheetOpen(false);
  };
  const goMine = () => (mine ? go(mine.id, null) : undefined);

  const changeAgent = (slug: string) => {
    if (slug === agent) return;
    setAgent(slug);
    setPlace(null);
    setQ("");
    setSelectedId(null);
    setUploads([]);
    bump();
    // The address keeps the agent, so a reload or a shared link lands on the same one.
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?agent=${encodeURIComponent(slug)}`);
  };

  const openNode = (node: DriveNode) => {
    if (!drive) return;
    if (node.kind === "folder") return go(drive.id, node.id);
    setSelectedId(node.id);
    windowStore.open(agent, drive.id, node);
  };
  const selectNode = (node: DriveNode) => {
    if (!drive) return;
    if (node.kind === "folder") return go(drive.id, node.id);
    if (node.parentId !== folderId) return go(drive.id, node.parentId, node.id);
    setSelectedId(node.id);
  };
  const preview = (node: DriveNode) => drive && windowStore.open(agent, drive.id, node);

  const path = listing?.path ?? [];
  const up = (() => {
    if (!current || current.kind === "directory") return null;
    if (path.length > 0) return () => go(current.driveId, path.length > 1 ? path[path.length - 2].id : null);
    if (drive?.kind === "shared") return goDirectory;
    return null;
  })();

  const write = drive ? canWrite(drive) && ready : false;

  const createFolder = async (name: string) => {
    if (!drive) return;
    await driveApi.newFolder(agent, drive.id, name, folderId);
    bump();
    toast.success(`Created ${name}`);
  };
  const createDrive = async (name: string) => {
    const made = await driveApi.createDrive(agent, name);
    reloadDrives();
    go(made.id, null);
    toast.success(`Created ${made.name}`);
  };

  const patchUpload = (id: string, patch: Partial<Upload>) => setUploads((list) => list.map((u) => (u.id === id ? { ...u, ...patch } : u)));
  const upload = async (files: File[]) => {
    if (!drive || !write || files.length === 0) return;
    const target = { driveId: drive.id, parent: folderId };
    const batch: Upload[] = files.map((file, index) => ({ id: `${Date.now()}-${index}-${file.name}`, name: file.name, progress: 0, status: "uploading" as const }));
    setUploads((list) => [...list.filter((u) => u.status === "error"), ...batch]);
    let uploaded = 0;
    for (const [index, file] of files.entries()) {
      const id = batch[index].id;
      if (file.size > MAX_UPLOAD) {
        patchUpload(id, { status: "error", error: "This file is over the 25 MB limit." });
        continue;
      }
      try {
        await uploadFile(agent, target.driveId, file, target.parent, (fraction) => patchUpload(id, { progress: fraction }));
        patchUpload(id, { progress: 1, status: "done" });
        uploaded += 1;
      } catch (error) {
        patchUpload(id, { status: "error", error: errorText(error) });
      }
    }
    if (uploaded > 0) bump();
    // Finished uploads clear themselves; failures stay until dismissed.
    setTimeout(() => setUploads((list) => list.filter((u) => u.status !== "done")), 2500);
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void upload([...event.dataTransfer.files]);
  };

  /** Sets the storage up again (provisioning is safe to repeat), then reads the drives once more. A viewer is told why not. */
  const retryStorage = async (quiet = false) => {
    if (!drive) return;
    try {
      await driveApi.provision(agent, drive.id);
    } catch (error) {
      if (!quiet) toast.error(errorText(error));
    }
    reloadDrives();
    bump();
  };

  // A drive that has never had its storage set up (an agent's My Drive before its first upload, or one that existed
  // before Drive shipped) is set up once when it is first opened, so nobody has to find the Check again button.
  const autoTried = useRef(new Set<string>());
  const provisionKey = drive && drive.storage === "provisioning" ? `${agent}:${drive.id}` : null;
  useEffect(() => {
    if (!provisionKey || autoTried.current.has(provisionKey)) return;
    autoTried.current.add(provisionKey);
    void retryStorage(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provisionKey]);

  const loadMore = async () => {
    if (!drive || !listing || !next) return;
    try {
      const page = await driveApi.nodes(agent, drive.id, { parent: folderId, q: dq, cursor: next });
      setMore((prev) => ({ base: listing, items: [...(prev && prev.base === listing ? prev.items : []), ...page.items], next: page.next }));
    } catch (error) {
      toast.error(errorText(error));
    }
  };

  const crumbs: Crumb[] = [{ label: "Drive", onSelect: goMine }];
  if (current?.kind === "directory") crumbs.push({ label: "Shared Drives" });
  else if (drive) {
    if (drive.kind === "shared") crumbs.push({ label: "Shared Drives", onSelect: goDirectory });
    crumbs.push({ label: drive.kind === "private" ? "My Drive" : drive.name, onSelect: () => go(drive.id, null) });
    for (const folder of path) crumbs.push({ label: folder.name, onSelect: () => go(drive.id, folder.id) });
  }

  const directory = current?.kind === "directory";
  const sharedDrives = (all ?? []).filter((d) => d.kind === "shared" && (!dq || d.name.toLowerCase().includes(dq.toLowerCase())));
  const agentName = console.agents.find((a) => a.slug === agent)?.name ?? agent;
  const title = directory ? "Shared Drives" : (listing?.folder?.name ?? (drive ? (drive.kind === "private" ? "My Drive" : drive.name) : "Drive"));
  const subtitle = directory
    ? `What ${agentName} can reach`
    : drive?.kind === "private"
      ? `Private to ${agentName}`
      : drive
        ? `${agentName} · ${roleLabel(drive.role)}`
        : "";

  const sidebar = (
    <DriveSidebar
      agents={console.agents}
      agent={agent}
      onAgent={changeAgent}
      drives={drives}
      place={current ?? { kind: "directory" }}
      version={version}
      onOpen={({ driveId, folderId: f }) => go(driveId, f)}
      onDirectory={goDirectory}
      className="h-full w-64 shrink-0"
    />
  );

  const body = () => {
    if (drives.status === "loading") return <Loading />;
    if (drives.status === "error") return <Problem title="Couldn't load your drives" message={drives.message} retry={reloadDrives} />;
    if (directory) {
      if (sharedDrives.length === 0)
        return <EmptyState Icon={UsersIcon} title={dq ? "No shared drives match" : "No shared drives yet"} />;
      return view === "grid" ? <DirectoryGrid drives={sharedDrives} onOpen={(d) => go(d.id, null)} /> : <DirectoryList drives={sharedDrives} onOpen={(d) => go(d.id, null)} />;
    }
    if (!drive) return <EmptyState Icon={FolderIcon} title="This drive isn't available" />;
    if (drive.storage === "failed")
      return <Problem title="This drive's storage failed to set up" message="Your files are safe. Try setting it up again." retry={() => void retryStorage()} label="Retry" />;
    if (drive.storage === "provisioning")
      return <Problem title="Setting up this drive's storage" message="This usually takes a few seconds. If it stays like this, check again to set it up once more." retry={() => void retryStorage()} label="Check again" />;
    if (listed.status === "loading") return <Loading />;
    if (listed.status === "error") return <Problem title="Couldn't load this folder" message={listed.message} retry={reloadListing} />;
    if (items.length === 0 && view !== "column") {
      if (dq) return <EmptyState Icon={FolderIcon} title="No files match your search" />;
      return <EmptyFolder canUpload={write} narrow={isMobile} onUpload={() => fileInput.current?.click()} />;
    }
    const context = { agent, driveId: drive.id };
    return (
      <>
        {view === "grid" && <GridView items={items} onOpen={openNode} {...context} />}
        {view === "list" && <ListView items={items} onOpen={openNode} />}
        {view === "column" && <ColumnView path={path} items={items} selectedId={selectedId} version={version} onSelect={selectNode} onPreview={preview} {...context} />}
        {next && (
          <div className="flex justify-center p-3">
            <Button variant="outline" size="sm" onClick={() => void loadMore()}>
              Load more
            </Button>
          </div>
        )}
      </>
    );
  };

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1">
      {!isMobile && foldersOpen && sidebar}
      {isMobile && (
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent side="left" className="w-72 p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Drive navigation</SheetTitle>
              <SheetDescription>Choose an agent, a location or a folder</SheetDescription>
            </SheetHeader>
            {sidebar}
          </SheetContent>
        </Sheet>
      )}
      <div
        className="flex min-h-0 min-w-0 flex-1 flex-col"
        onDragOver={(event) => {
          if (!write) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <DriveToolbar
          crumbs={crumbs}
          onUp={up}
          foldersOpen={isMobile ? sheetOpen : foldersOpen}
          onToggleFolders={() => (isMobile ? setSheetOpen(true) : setFoldersOpen((open) => !open))}
          q={q}
          onQ={setQ}
          searchLabel={directory ? "Search shared drives" : "Search this folder"}
          view={view}
          onView={setView}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-2 pb-1">
          <div className="min-w-0">
            <h1 className="truncate text-xl leading-6 font-semibold tracking-tight">{title}</h1>
            {subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2">
            {drive?.kind === "shared" && drive.role === "owner" && (
              <Button variant="outline" onClick={() => setDialog("share")}>
                <UsersIcon className="size-4" />
                Share drive
              </Button>
            )}
            {(directory || write) && (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button />}>
                  <PlusIcon className="size-4" />
                  New
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {directory ? (
                    <DropdownMenuItem onClick={() => setDialog("drive")}>
                      <UsersIcon /> New shared drive
                    </DropdownMenuItem>
                  ) : (
                    <>
                      <DropdownMenuItem onClick={() => setDialog("folder")}>
                        <FolderIcon /> New folder
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => fileInput.current?.click()}>
                        <CloudUploadIcon /> Upload files
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <Input
              ref={fileInput}
              type="file"
              multiple
              className="sr-only"
              tabIndex={-1}
              aria-label="Upload files"
              onChange={(event) => {
                void upload([...(event.target.files ?? [])]);
                event.target.value = "";
              }}
            />
          </div>
        </div>
        <div className={`min-h-0 flex-1 overflow-auto ${dragging ? "bg-muted/40" : ""}`.trim()}>{body()}</div>
        <UploadPanel uploads={uploads} onDismiss={(id) => setUploads((list) => list.filter((u) => u.id !== id))} />
      </div>
      <NewFolderDialog open={dialog === "folder"} onOpenChange={(open) => !open && setDialog(null)} onCreate={createFolder} />
      <NewFolderDialog open={dialog === "drive"} onOpenChange={(open) => !open && setDialog(null)} onCreate={createDrive} drive />
      {drive && drive.kind === "shared" && (
        <ShareDialog agent={agent} drive={drive} open={dialog === "share"} onOpenChange={(open) => !open && setDialog(null)} onChanged={reloadDrives} />
      )}
      <PreviewWindows />
    </div>
  );
}

/** Drive: the files of the workspace's agents, one agent at a time, in the console's shell at full width. */
export function DriveScreen({ console, agent }: Props) {
  return (
    <ConsoleShell console={console} section="Drive" fill>
      {agent ? <Workspace key={console.orgId ?? "none"} console={console} initialAgent={agent} /> : <EmptyState Icon={FolderIcon} title="Add an agent to use Drive" />}
    </ConsoleShell>
  );
}
