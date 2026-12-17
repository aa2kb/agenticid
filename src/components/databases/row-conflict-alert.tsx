import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ConflictLine } from "./row-conflict";

type Props = {
  /** The latest saved record, or null when it could not be read. */
  lines: ConflictLine[] | null;
  pending: boolean;
  onKeep: () => void;
  onReload: () => void;
};

/** A save refused because someone else changed the record first. The person's draft stays in the form; the choice is explicit. */
export function RowConflictAlert({ lines, pending, onKeep, onReload }: Props) {
  return (
    <Alert variant="destructive" role="alert">
      <AlertTitle>Someone else changed this record</AlertTitle>
      <AlertDescription>
        <div className="grid gap-2">
          <div>Your changes were not saved and are still in the form. Keep them and save on top of the latest, or reload the record to see the latest values.</div>
          {lines && lines.length > 0 && (
            <div className="grid gap-0.5">
              {lines.map((line) => (
                <div key={line.key}>
                  {line.label}: you {line.you}, now {line.now}
                </div>
              ))}
            </div>
          )}
          <div>
            <Button size="sm" disabled={pending || lines === null} aria-busy={pending} onClick={onKeep}>
              {pending ? "Saving…" : "Keep my changes and save"}
            </Button>
          </div>
        </div>
      </AlertDescription>
      <AlertAction>
        <Button variant="outline" size="sm" disabled={pending} onClick={onReload}>
          Reload record
        </Button>
      </AlertAction>
    </Alert>
  );
}
