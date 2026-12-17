import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox";

export type AgentOption = { slug: string; name: string };

type Props = { id: string; agents: AgentOption[]; value: string | null; onChange: (slug: string | null) => void; placeholder?: string };

/** One agent, found by typing; the value is its slug (the API takes an id or a slug). */
export function AgentPicker({ id, agents, value, onChange, placeholder = "Search agents…" }: Props) {
  const selected = agents.find((a) => a.slug === value) ?? null;
  return (
    <Combobox
      items={agents}
      value={selected}
      itemToStringValue={(agent: AgentOption) => `${agent.name} ${agent.slug}`}
      itemToStringLabel={(agent: AgentOption) => agent.name}
      isItemEqualToValue={(item, other) => item.slug === other.slug}
      onValueChange={(next: AgentOption | null) => onChange(next?.slug ?? null)}
    >
      <ComboboxInput id={id} placeholder={placeholder} showClear />
      <ComboboxContent>
        <ComboboxEmpty>No agent found</ComboboxEmpty>
        <ComboboxList>
          {(agent: AgentOption) => (
            <ComboboxItem key={agent.slug} value={agent}>
              {agent.name}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
