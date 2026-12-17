import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useFocus } from "@/hooks/use-focus";
import type { SetupError } from "@/hooks/use-workspace-setup";
import { pendingProps, type WorkspaceFlow } from "@/lib/workspace/form";
import { NAME_MAX } from "@/lib/workspace/rules";

export function Failure({ id, error }: { id?: string; error: string | null | undefined }) {
  return error ? (
    <p id={id} role="alert" className="text-sm text-destructive">
      {error}
    </p>
  ) : null;
}

type FieldProps = { id: string; label: string; error: SetupError | null; field: "name" | "slug" } & React.ComponentProps<typeof Input>;

function Field({ id, label, error, field, ...input }: FieldProps) {
  const message = error?.field === field ? error.message : null;
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} aria-invalid={message ? true : undefined} aria-describedby={message ? `${id}-error` : undefined} {...input} />
      <Failure id={`${id}-error`} error={message} />
    </div>
  );
}

/** Name and address: the same form on the first-run card and in the "New workspace" dialog. */
export function WorkspaceForm({ flow }: { flow: WorkspaceFlow }) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void flow.create();
  };
  // `error` is a new object on every failed submit, so the effect runs again each time.
  useFocus(flow.error?.field ? `workspace-${flow.error.field}` : null, flow.pending === null);
  return (
    <form className="grid gap-4" onSubmit={submit} noValidate>
      <Field id="workspace-name" label="Name" field="name" error={flow.error} value={flow.name} onChange={(e) => flow.setName(e.target.value)} maxLength={NAME_MAX} autoComplete="organization" required />
      <Field id="workspace-slug" label="Address" field="slug" error={flow.error} value={flow.slug} onChange={(e) => flow.setSlug(e.target.value.toLowerCase())} maxLength={32} autoCapitalize="none" spellCheck={false} required />
      <Button type="submit" {...pendingProps(flow)}>
        {flow.pending === "create" ? "Creating team…" : "Create team"}
      </Button>
      <Failure error={flow.error?.field ? null : flow.error?.message} />
    </form>
  );
}
