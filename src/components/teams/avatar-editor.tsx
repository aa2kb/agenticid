import { useState, type ReactNode } from "react";
import { AgentAvatar } from "@/components/teams/agent-avatar";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { AVATAR_COLORS, AVATAR_EYES, AVATAR_SHAPES, randomAvatar, type Avatar } from "@/lib/agent/avatar";
import { GitBranchIcon as ArrowMixIcon } from "@/components/icons";
import { PencilEditIcon as PencilIcon } from "@/components/icons";

type Part = "shape" | "eyes" | "color";
const PARTS: { part: Part; label: string; options: readonly string[] }[] = [
  { part: "shape", label: "Shape", options: AVATAR_SHAPES },
  { part: "eyes", label: "Eyes", options: AVATAR_EYES },
  { part: "color", label: "Colour", options: AVATAR_COLORS },
];

const title = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** One row of choices; each choice is a small picture of the draft with that choice, so every change is visible before it is applied. */
function Choices({ draft, part, label, options, onPick }: { draft: Avatar; part: Part; label: string; options: readonly string[]; onPick: (next: Avatar) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <ToggleGroup
        variant="outline"
        size="lg"
        spacing={1}
        multiple={false}
        value={[draft[part]]}
        onValueChange={(next) => {
          const chosen = next[0];
          if (chosen) onPick({ ...draft, [part]: chosen } as Avatar);
        }}
        aria-label={label}
        className="flex-wrap"
      >
        {options.map((option) => (
          <ToggleGroupItem key={option} value={option} aria-label={`${label} ${title(option)}`} title={title(option)} className="size-11 p-0.5">
            <AgentAvatar name="" look={{ ...draft, [part]: option } as Avatar} className="size-9" />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

type Props = {
  name: string;
  value: Avatar;
  /** Called with the chosen look. A rejected promise keeps the editor open with the draft. */
  onApply: (next: Avatar) => void | Promise<void>;
  applyLabel: string;
  size?: string;
  /** Shown beside the buttons when saving failed. */
  error?: ReactNode;
};

/**
 * The avatar picture with a pencil at its top right. It opens an editor just below the picture: shape, eyes and colour with a live preview,
 * Randomize on the left, Apply (or Save avatar) on the right. Closing it any other way drops the draft.
 */
export function AvatarEditor({ name, value, onApply, applyLabel, size = "size-24", error }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Avatar>(value);
  const [pending, setPending] = useState(false);

  const change = (next: boolean) => {
    if (next) setDraft(value);
    setOpen(next);
  };

  const apply = async () => {
    setPending(true);
    try {
      await onApply(draft);
      setOpen(false);
    } catch {
      // The caller shows why; the draft stays.
    } finally {
      setPending(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger render={<Button variant="ghost" aria-label="Edit avatar" className={`relative h-auto p-0 ${size}`} />}>
        <AgentAvatar name={name} look={value} className="size-full" />
        <Badge variant="secondary" className="absolute top-0 right-0">
          <PencilIcon />
        </Badge>
      </PopoverTrigger>
      <PopoverContent side="bottom" align="start" className="w-[min(22rem,calc(100vw-2rem))] gap-4 p-4">
        <PopoverHeader>
          <PopoverTitle>Edit avatar</PopoverTitle>
          <PopoverDescription>Changes show at once; nothing is saved until you apply.</PopoverDescription>
        </PopoverHeader>
        <div className="flex justify-center">
          <AgentAvatar name={name} look={draft} className="size-24" />
        </div>
        {PARTS.map((p) => (
          <Choices key={p.part} draft={draft} part={p.part} label={p.label} options={p.options} onPick={setDraft} />
        ))}
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="outline" onClick={() => setDraft(randomAvatar())} disabled={pending}>
            <ArrowMixIcon />
            Randomize
          </Button>
          <Button type="button" onClick={() => void apply()} disabled={pending} focusableWhenDisabled={pending}>
            {pending ? "Saving…" : applyLabel}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
