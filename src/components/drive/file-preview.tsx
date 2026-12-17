import ReactMarkdown from "react-markdown";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { contentUrl, downloadFile, DriveError, errorText } from "@/lib/drive/api";
import { formatBytes, previewKind } from "@/lib/drive/format";
import type { DriveNode } from "@/lib/drive/types";
import { CloudArrowDownloadIcon as CloudDownloadIcon } from "@/components/icons";
import { FileIcon as FileGlyph } from "@/components/icons";
import { PhotoImageIcon as PictureIcon } from "@/components/icons";
import { Picture } from "./picture";
import { useLoad } from "./use-load";

/** Text is read in part: a preview, not an editor. */
const TEXT_LIMIT = 256 * 1024;

function Failure({ title, description, action }: { title: string; description?: string; action?: { label: string; run: () => void } }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileGlyph />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {action && (
        <EmptyContent>
          <Button size="sm" onClick={action.run}>
            <CloudDownloadIcon className="size-4" />
            {action.label}
          </Button>
        </EmptyContent>
      )}
    </Empty>
  );
}

/** Descendant styles only: the markdown's own elements carry no classes, and the theme has no typography plugin. */
const MARKDOWN =
  "text-sm leading-relaxed break-words [&_h1]:mt-4 [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1 [&_h3]:font-semibold [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:my-2 [&_pre]:overflow-auto [&_pre]:text-xs [&_code]:font-mono [&_code]:text-xs [&_blockquote]:my-2 [&_blockquote]:pl-3 [&_blockquote]:italic";

function TextPreview({ agent, driveId, node, markdown }: { agent: string; driveId: string; node: DriveNode; markdown: boolean }) {
  const url = contentUrl(agent, driveId, node.id);
  const [state, reload] = useLoad(url, async (signal) => {
    const response = await fetch(url, { credentials: "same-origin", signal, headers: { range: `bytes=0-${TEXT_LIMIT - 1}` } });
    if (!response.ok) throw new DriveError(response.status, "error", "This file could not be opened.");
    return response.text();
  });
  if (state.status === "loading")
    return (
      <div className="grid gap-2 p-4" aria-busy="true">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
    );
  if (state.status === "error") return <Failure title="Couldn't open this file" description={errorText(new Error(state.message))} action={{ label: "Try again", run: reload }} />;
  const cut = (node.size ?? 0) > TEXT_LIMIT;
  return (
    <div className="p-4">
      {markdown ? (
        // No raw HTML (react-markdown drops it), no images (they would load from anywhere) and no links (they would leave the app).
        <div className={MARKDOWN}>
          <ReactMarkdown disallowedElements={["img", "a"]} unwrapDisallowed>
            {state.data}
          </ReactMarkdown>
        </div>
      ) : (
        <pre className="font-mono text-xs break-words whitespace-pre-wrap">{state.data}</pre>
      )}
      {cut && <p className="mt-3 text-xs text-muted-foreground">Showing the first {formatBytes(TEXT_LIMIT)}. Download the file to read the rest.</p>}
    </div>
  );
}

/** What is inside a file: the types the server shows inline, and a download for the rest. */
export function FilePreview({ agent, driveId, node }: { agent: string; driveId: string; node: DriveNode }) {
  const kind = previewKind(node.contentType);
  const url = contentUrl(agent, driveId, node.id);
  if (kind === "image")
    return (
      <div className="flex size-full items-center justify-center p-2">
        <Picture
          src={url}
          alt={node.name}
          fallback={
            <span className="flex flex-col items-center gap-2 text-sm">
              <PictureIcon className="size-8" />
              Couldn't load this image
            </span>
          }
        />
      </div>
    );
  if (kind === "audio")
    return (
      <div className="flex size-full items-center p-4">
        <audio controls preload="metadata" src={url} aria-label={node.name} className="w-full" />
      </div>
    );
  if (kind === "markdown" || kind === "text") return <TextPreview agent={agent} driveId={driveId} node={node} markdown={kind === "markdown"} />;
  return (
    <Failure
      title="No preview for this file type"
      description="Download it to open it on your computer."
      action={{ label: "Download", run: () => downloadFile(agent, driveId, node) }}
    />
  );
}
