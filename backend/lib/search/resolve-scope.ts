import type { ItemContext } from "../items/context";
import { AREA_SCOPES } from "./area-scopes";
import { locationScope } from "./location-scope";
import type { Scope } from "./scope";

const ALL: Scope = {
  value: "all",
  label: "All sources",
  drive: true,
  records: true,
  tables: true,
  inside: null,
  kinds: null,
  recordKinds: null,
};

/** Where to look: everything, one area, or inside one place the asker may open. */
export async function resolveScope(ctx: ItemContext, asked: string): Promise<Scope> {
  const value = asked.trim();
  const name = value.toLowerCase();
  if (name === "" || name === "all") return ALL;
  return AREA_SCOPES.get(name) ?? locationScope(ctx, value);
}
