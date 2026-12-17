import type { ComponentProps } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { AvatarEditor } from "@/components/teams/avatar-editor";
import { TeamPicker, type TeamOption } from "@/components/teams/team-picker";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { fieldId, type AgentField, type useNewAgent } from "@/hooks/use-new-agent";
import { AGENT_SLUG_MAX, NAME_PART_MAX } from "@/lib/agent/rules";

type Form = ReturnType<typeof useNewAgent>;

/** What a field needs to say it is wrong, and which message and hint describe it. */
function fieldState(form: Form, field: AgentField, hint?: string) {
  const message = form.error?.field === field ? form.error.message : null;
  const errorId = `${fieldId(field)}-error`;
  const describedBy = [hint, message ? errorId : null].filter(Boolean).join(" ") || undefined;
  return { message, errorId, input: { id: fieldId(field), "aria-invalid": message ? true : undefined, "aria-describedby": describedBy } };
}

type NameProps = { flow: Form; field: "first" | "last"; label: string } & ComponentProps<typeof Input>;

function NameField({ flow, field, label, ...props }: NameProps) {
  const state = fieldState(flow, field);
  return (
    <Field data-invalid={state.message ? true : undefined}>
      <FieldLabel htmlFor={fieldId(field)}>{label}</FieldLabel>
      <Input {...state.input} {...props} maxLength={NAME_PART_MAX} autoComplete="off" />
      <FieldError id={state.errorId}>{state.message}</FieldError>
    </Field>
  );
}

/** The agent's own address (labelled "Address name"): the first part is typed, the workspace's part is fixed. */
function AddressField({ form, suffix }: { form: Form; suffix: string }) {
  const hint = `${fieldId("slug")}-hint`;
  const state = fieldState(form, "slug", `${fieldId("slug")}-suffix ${hint}`);
  return (
    <Field data-invalid={state.message ? true : undefined}>
      <FieldLabel htmlFor={fieldId("slug")}>Address name</FieldLabel>
      <InputGroup>
        <InputGroupInput
          {...state.input}
          value={form.slug}
          onChange={(e) => form.setSlug(e.target.value.toLowerCase())}
          maxLength={AGENT_SLUG_MAX}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          required
        />
        <InputGroupAddon align="block-end">
          <InputGroupText id={`${fieldId("slug")}-suffix`} className="break-all">
            {suffix}
          </InputGroupText>
        </InputGroupAddon>
      </InputGroup>
      <FieldDescription id={hint}>This address can't be changed later.</FieldDescription>
      <FieldError id={state.errorId}>{state.message}</FieldError>
    </Field>
  );
}

type FormProps = { form: Form; suffix: string; teams?: TeamOption[]; lockedTeam?: string | null };

export function NewAgentForm({ form, suffix, teams = [], lockedTeam = null }: FormProps) {
  const general = form.error && !form.error.field ? form.error.message : null;
  return (
    <form className="grid gap-4" onSubmit={(event) => void form.submit(event)} noValidate>
      <FieldGroup>
        <NameField flow={form} field="first" label="First name" value={form.first} onChange={(e) => form.setFirst(e.target.value)} required />
        <NameField flow={form} field="last" label="Last name" value={form.last} onChange={(e) => form.setLast(e.target.value)} />
        <AddressField form={form} suffix={suffix} />
        <Field>
          <FieldLabel>Avatar</FieldLabel>
          <div className="flex items-center gap-3">
            <AvatarEditor name={`${form.first} ${form.last}`.trim()} value={form.avatar} onApply={form.setAvatar} applyLabel="Apply" size="size-16" />
            <FieldDescription>Pick the shape, eyes and colour, or leave the random one.</FieldDescription>
          </div>
        </Field>
        {teams.length > 0 && (
          <Field>
            <FieldLabel htmlFor="new-agent-teams">Teams</FieldLabel>
            <TeamPicker id="new-agent-teams" teams={teams} value={form.teamIds} onChange={form.setTeamIds} locked={lockedTeam} />
            <FieldDescription>The agent is in All Agents automatically. Add it to other teams here.</FieldDescription>
          </Field>
        )}
        <Field orientation="horizontal">
          <Switch id="new-agent-create-teams" checked={form.canCreateTeams} onCheckedChange={form.setCanCreateTeams} />
          <FieldLabel htmlFor="new-agent-create-teams">Can create teams</FieldLabel>
        </Field>
      </FieldGroup>
      {general && (
        <Alert variant="destructive">
          <AlertDescription>{general}</AlertDescription>
        </Alert>
      )}
      <DialogFooter>
        {/* While it runs the button ignores presses but keeps the keyboard. */}
        <Button type="submit" disabled={form.pending} focusableWhenDisabled={form.pending}>
          {form.pending ? "Adding…" : "Add agent"}
        </Button>
      </DialogFooter>
    </form>
  );
}
