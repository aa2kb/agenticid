import { Combobox, ComboboxChip, ComboboxChips, ComboboxChipsInput, ComboboxContent, ComboboxEmpty, ComboboxItem, ComboboxList, ComboboxValue, useComboboxAnchor } from "@/components/ui/combobox";

export type TeamOption = { id: string; name: string };

type Props = { id: string; teams: TeamOption[]; value: string[]; onChange: (ids: string[]) => void; locked?: string | null; placeholder?: string };

/**
 * Several teams at once. `locked` is a team the agent is created from: it stays selected and cannot be removed.
 * (All Agents is not offered: every active agent is in it already.)
 */
export function TeamPicker({ id, teams, value, onChange, locked = null, placeholder = "Add teams…" }: Props) {
  const anchor = useComboboxAnchor();
  const selected = value.map((teamId) => teams.find((t) => t.id === teamId)).filter((t): t is TeamOption => !!t);
  return (
    <Combobox
      multiple
      items={teams}
      value={selected}
      itemToStringValue={(team: TeamOption) => team.name}
      itemToStringLabel={(team: TeamOption) => team.name}
      isItemEqualToValue={(item, other) => item.id === other.id}
      onValueChange={(next: TeamOption[]) => {
        const ids = next.map((t) => t.id);
        onChange(locked && !ids.includes(locked) ? [locked, ...ids] : ids);
      }}
    >
      <ComboboxChips ref={anchor}>
        <ComboboxValue>
          {(chosen: TeamOption[]) => (
            <>
              {chosen.map((team) => (
                <ComboboxChip key={team.id} showRemove={team.id !== locked}>
                  {team.name}
                </ComboboxChip>
              ))}
              <ComboboxChipsInput id={id} placeholder={chosen.length ? "" : placeholder} />
            </>
          )}
        </ComboboxValue>
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>No team found</ComboboxEmpty>
        <ComboboxList>
          {(team: TeamOption) => (
            <ComboboxItem key={team.id} value={team}>
              {team.name}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
