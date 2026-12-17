import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { MultipleCrossCancelIcon as CrossSquareIcon } from "@/components/icons";

export type Upload = { id: string; name: string; progress: number; status: "uploading" | "done" | "error"; error?: string };

/** Files on their way up: progress for each, and the reason for each that failed (dismissed by hand). */
export function UploadPanel({ uploads, onDismiss }: { uploads: Upload[]; onDismiss: (id: string) => void }) {
  if (uploads.length === 0) return null;
  return (
    <Card size="sm" className="m-3 shrink-0 gap-2 py-2" aria-label="Uploads" role="region">
      <div className="max-h-40 overflow-y-auto px-3">
        {uploads.map((upload) => (
          <div key={upload.id} className="flex items-center gap-3 py-1.5">
            <div className="grid min-w-0 flex-1 gap-1">
              <span className="truncate text-sm" title={upload.name}>
                {upload.name}
              </span>
              {upload.status === "error" ? (
                <span role="alert" className="text-xs text-destructive">
                  {upload.error ?? "Upload failed"}
                </span>
              ) : (
                <Progress value={Math.round(upload.progress * 100)} aria-label={`Uploading ${upload.name}`} />
              )}
            </div>
            <span className="shrink-0 text-xs text-muted-foreground">
              {upload.status === "done" ? "Done" : upload.status === "uploading" ? `${Math.round(upload.progress * 100)}%` : "Failed"}
            </span>
            {upload.status !== "uploading" && (
              <Button variant="ghost" size="icon-xs" aria-label={`Dismiss ${upload.name}`} onClick={() => onDismiss(upload.id)}>
                <CrossSquareIcon className="size-3" />
              </Button>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
