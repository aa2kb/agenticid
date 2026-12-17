import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@/components/ui/item";
import type { Detail } from "@/lib/items/api";

/** The facts of an item as stock Item rows: what each one is, then its value. */
export function ItemDetails({
  details,
  columns,
}: {
  details: Detail[];
  columns?: boolean;
}) {
  return (
    <ItemGroup className={columns ? "gap-2 sm:grid sm:grid-cols-2" : "gap-2"}>
      {details.map((d) => (
        <Item key={d.label} size="xs" variant="muted">
          <ItemContent className="min-w-0">
            <ItemDescription>{d.label}</ItemDescription>
            <ItemTitle className="break-words">{d.value}</ItemTitle>
          </ItemContent>
        </Item>
      ))}
    </ItemGroup>
  );
}
