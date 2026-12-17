import { type PointerEvent as ReactPointerEvent, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { ItemLinkButton } from "@/components/items/item-link-button";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { formatBytes } from "@/lib/drive/format";
import { minimizedTabs, type PreviewWindow, visibleWindows, windowStore, useWindows } from "@/lib/drive/windows";
import { CloudArrowDownloadIcon as CloudDownloadIcon } from "@/components/icons";
import { MultipleCrossCancelIcon as CrossSquareIcon } from "@/components/icons";
import { ArrowRightIcon as MaximizeIcon } from "@/components/icons";
import { MinusIcon } from "@/components/icons";
import { FileIcon } from "./file-icon";
import { downloadFile } from "@/lib/drive/api";
import { FilePreview } from "./file-preview";

/** Windows stay below dialogs and the toast layer (z-50) and above the sidebars (z-10). */
const BASE_Z = 31;
const MAX_Z = 49;

/**
 * A floating preview window. There is no stock floating window, and per-element `style` is not allowed in our JSX,
 * so the window's place and size (data that changes while it is dragged) are written to the element from the store
 * in a layout effect, before the browser paints. Everything it looks like comes from the stock Card.
 */
function FloatingWindow({ win, rank, front }: { win: PreviewWindow; rank: number; front: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ kind: "move" | "resize"; px: number; py: number; a: number; b: number } | null>(null);
  const { id, node } = win;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.left = `${win.x}px`;
    el.style.top = `${win.y}px`;
    el.style.width = `${win.width}px`;
    el.style.height = `${win.height}px`;
    el.style.zIndex = String(Math.min(BASE_Z + rank, MAX_Z));
  }, [win.x, win.y, win.width, win.height, rank]);

  const start = (kind: "move" | "resize") => (event: ReactPointerEvent<HTMLElement>) => {
    if (win.mode !== "normal" || event.button !== 0) return;
    if (kind === "move" && (event.target as HTMLElement).closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = kind === "move" ? { kind, px: event.clientX, py: event.clientY, a: win.x, b: win.y } : { kind, px: event.clientX, py: event.clientY, a: win.width, b: win.height };
  };
  const drag = (event: ReactPointerEvent<HTMLElement>) => {
    const g = gesture.current;
    if (!g) return;
    const dx = event.clientX - g.px;
    const dy = event.clientY - g.py;
    if (g.kind === "move") windowStore.move(id, g.a + dx, g.b + dy);
    else windowStore.resize(id, g.a + dx, g.b + dy);
  };
  const end = () => {
    gesture.current = null;
  };

  const maximized = win.mode === "maximized";
  return (
    <Card
      ref={ref}
      role="dialog"
      aria-label={`Preview of ${node.name}`}
      tabIndex={-1}
      className="fixed flex flex-col gap-0 py-0"
      onPointerDownCapture={() => !front && windowStore.focus(id)}
      onKeyDown={(event) => event.key === "Escape" && windowStore.close(id)}
    >
      <div
        className="flex shrink-0 touch-none items-center gap-2 px-3 py-2 select-none"
        onPointerDown={start("move")}
        onPointerMove={drag}
        onPointerUp={end}
        onPointerCancel={end}
        onDoubleClick={() => windowStore.toggleMaximize(id)}
      >
        <FileIcon node={node} className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium" title={node.name}>
          {node.name}
        </span>
        <Button variant="ghost" size="icon-sm" aria-label={`Minimize ${node.name}`} onClick={() => windowStore.minimize(id)}>
          <MinusIcon className="size-4" />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={`${maximized ? "Restore" : "Maximize"} ${node.name}`} onClick={() => windowStore.toggleMaximize(id)}>
          <MaximizeIcon className="size-4" />
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label={`Close ${node.name}`} onClick={() => windowStore.close(id)}>
          <CrossSquareIcon className="size-4" />
        </Button>
      </div>
      <Separator />
      <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-1.5">
        <span className="text-xs text-muted-foreground">{formatBytes(node.size) || "File"}</span>
        <div className="flex items-center gap-2">
          <ItemLinkButton itemRef={`file/${node.id}`} agent={win.agent} size="xs" />
          <Button variant="outline" size="xs" onClick={() => downloadFile(win.agent, win.driveId, node)}>
            <CloudDownloadIcon className="size-3" />
            Download
          </Button>
        </div>
      </div>
      <Separator />
      <div className="min-h-0 flex-1 overflow-auto">
        <FilePreview agent={win.agent} driveId={win.driveId} node={node} />
      </div>
      {!maximized && (
        <div
          aria-hidden="true"
          className="absolute right-0 bottom-0 size-5 cursor-se-resize touch-none"
          onPointerDown={start("resize")}
          onPointerMove={drag}
          onPointerUp={end}
          onPointerCancel={end}
        />
      )}
    </Card>
  );
}

/**
 * A minimized window: a compact tab on the bottom edge. The card is pushed past the screen's edge by its own bottom
 * padding, so only its top corners show as rounded.
 */
function MinimizedTab({ win }: { win: PreviewWindow }) {
  const { node, id } = win;
  return (
    <Card size="sm" className="pointer-events-auto max-w-52 translate-y-4 flex-row items-center gap-0 py-0 pr-1 pb-4 pl-1">
      <Button variant="ghost" size="sm" className="min-w-0 flex-1 justify-start" aria-label={`Restore ${node.name}`} onClick={() => windowStore.focus(id)}>
        <FileIcon node={node} className="size-4 shrink-0" />
        <span className="truncate">{node.name}</span>
      </Button>
      <Button variant="ghost" size="icon-xs" aria-label={`Close ${node.name}`} onClick={() => windowStore.close(id)}>
        <CrossSquareIcon className="size-3" />
      </Button>
    </Card>
  );
}

/** The windows and their tabs, above both sidebars. Mounted by the Drive screen only, so they are hidden elsewhere; the store keeps them. */
export function PreviewWindows() {
  const all = useWindows();
  // Portals need document.body, so nothing renders on the server or in the first client pass.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  useEffect(() => {
    const fitAll = () => windowStore.clampAll();
    fitAll();
    window.addEventListener("resize", fitAll);
    return () => window.removeEventListener("resize", fitAll);
  }, []);
  if (!mounted) return null;
  // Rendered in the order they were opened, so a window brought forward is never moved in the DOM (an audio player would stop).
  const ranked = visibleWindows(all);
  const rankOf = new Map(ranked.map((win, rank) => [win.id, rank]));
  const open = all.filter((win) => win.mode !== "minimized");
  const tabs = minimizedTabs(all);
  return createPortal(
    <>
      {open.map((win) => (
        <FloatingWindow key={win.id} win={win} rank={rankOf.get(win.id) ?? 0} front={rankOf.get(win.id) === ranked.length - 1} />
      ))}
      {tabs.length > 0 && (
        <div className="pointer-events-none fixed right-2 bottom-0 left-2 z-40 flex flex-wrap items-end gap-1" aria-label="Minimized previews" role="group">
          {tabs.map((win) => (
            <MinimizedTab key={win.id} win={win} />
          ))}
        </div>
      )}
    </>,
    document.body,
  );
}
