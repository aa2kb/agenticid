import { type ReactNode, useState } from "react";
import { errorText } from "@/lib/databases/api";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="grid gap-3 p-4" aria-busy="true" aria-label={label}>
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

/** An error with the way out: what happened, and one button for the obvious next step. */
export function Problem({ title, message, retry, label = "Try again", children }: { title: string; message?: string; retry?: () => void; label?: string; children?: ReactNode }) {
  return (
    <div className="p-3 sm:p-4">
      <Alert variant="destructive">
        <AlertTitle>{title}</AlertTitle>
        {message && <AlertDescription>{message}</AlertDescription>}
        {retry && (
          <AlertAction>
            <Button variant="outline" size="sm" onClick={retry}>
              {label}
            </Button>
          </AlertAction>
        )}
        {children}
      </Alert>
    </div>
  );
}

/** A refusal shown under a form, announced to screen readers when it appears. */
export function Failure({ message, id }: { message: string | null; id?: string }) {
  return message ? (
    <p id={id} role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

/**
 * A schema edit refused because someone else changed the table or field first: the plain message, and one action that
 * loads the latest definition. What the person typed stays in the form for another try.
 */
export function StaleNotice({ message, onLoad }: { message: string; onLoad: () => Promise<void> }) {
  const [state, setState] = useState<"idle" | "loading" | "loaded">("idle");
  const [failure, setFailure] = useState<string | null>(null);
  const load = async () => {
    setState("loading");
    setFailure(null);
    try {
      await onLoad();
      setState("loaded");
    } catch (caught) {
      setFailure(errorText(caught));
      setState("idle");
    }
  };
  return (
    <div className="grid gap-2" role="alert">
      <p className="text-sm text-destructive">{state === "loaded" ? "Loaded the latest. What you typed is kept: save again to apply it." : message}</p>
      {failure && <p className="text-sm text-destructive">{failure}</p>}
      {state !== "loaded" && (
        <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={state === "loading"} aria-busy={state === "loading"} onClick={() => void load()}>
          {state === "loading" ? "Loading…" : "Load the latest"}
        </Button>
      )}
    </div>
  );
}
