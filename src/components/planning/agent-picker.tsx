import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AgentRef } from "@/lib/console/types";
import { BotIcon as ArtificialIntelligenceIcon } from "@/components/icons";

/** Whose calendar or tasks the screen shows: the agents of the workspace. The address keeps the choice (?agent=). */
export function AgentPicker({
  agents,
  agent,
  onAgent,
  label,
}: {
  agents: AgentRef[];
  agent: string;
  onAgent: (slug: string) => void;
  label: string;
}) {
  const items = agents.map((a) => ({ value: a.slug, label: a.name }));
  return (
    <Select
      items={items}
      value={agent}
      onValueChange={(value) => onAgent(value as string)}
    >
      <SelectTrigger aria-label={label} className="h-9 w-full min-w-0 sm:w-56">
        <Avatar size="sm">
          <AvatarFallback>
            <ArtificialIntelligenceIcon className="size-3.5" />
          </AvatarFallback>
        </Avatar>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
