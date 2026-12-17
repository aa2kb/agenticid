import { useState, type FormEvent, type ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { failureText } from "@/lib/teams/api";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  submitLabel: string;
  pendingLabel?: string;
  destructive?: boolean;
  /** True while the answers cannot be sent yet. */
  incomplete?: boolean;
  /** Does the work. A rejection shows its message here and keeps the dialog open. */
  run: () => Promise<unknown>;
  children?: ReactNode;
};

/** A small form in a dialog: fields, one action, and the server's reason when it refuses. Nothing is closed while the request runs. */
export function ActionDialog({ open, onOpenChange, title, description, submitLabel, pendingLabel = "Working…", destructive, incomplete, run, children }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = (next: boolean) => {
    if (pending) return;
    if (next) setError(null);
    onOpenChange(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending || incomplete) return;
    setPending(true);
    setError(null);
    try {
      await run();
      onOpenChange(false);
    } catch (failure) {
      setError(failureText(failure));
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(event) => void submit(event)} noValidate>
          {children}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={pending || incomplete} focusableWhenDisabled={pending}>
              {pending ? pendingLabel : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
