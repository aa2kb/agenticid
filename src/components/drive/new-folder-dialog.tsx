import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorText } from "@/lib/drive/api";
import { cleanName } from "@/lib/drive/format";

/** Mounted only while open, so the name starts empty each time. */
function Form({ onCreate, onDone, drive }: { onCreate: (name: string) => Promise<void>; onDone: () => void; drive: boolean }) {
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const clean = cleanName(name);
    if (!clean) return setError(drive ? "Give the drive a name." : "Give the folder a name.");
    setPending(true);
    setError(null);
    try {
      await onCreate(clean);
      onDone();
    } catch (caught) {
      setError(errorText(caught));
      setPending(false);
    }
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>{drive ? "New shared drive" : "New folder"}</DialogTitle>
        <DialogDescription>{drive ? "A shared drive is owned by this agent, and you choose who else can use it." : "Folders keep files in this location together."}</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit} noValidate>
        <div className="grid gap-2">
          <Label htmlFor="drive-folder-name">Name</Label>
          <Input
            id="drive-folder-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={255}
            autoFocus
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "drive-folder-error" : undefined}
          />
          {error && (
            <p id="drive-folder-error" role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending ? "Creating…" : drive ? "Create drive" : "Create folder"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function NewFolderDialog({ open, onOpenChange, onCreate, drive = false }: { open: boolean; onOpenChange: (open: boolean) => void; onCreate: (name: string) => Promise<void>; drive?: boolean }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <Form onCreate={onCreate} onDone={() => onOpenChange(false)} drive={drive} />
      </DialogContent>
    </Dialog>
  );
}
