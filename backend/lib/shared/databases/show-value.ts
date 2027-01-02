import type { Rules, Shown, Stored } from "./field-def";
import { DECIMAL } from "./limits";
import { showDecimal } from "./show-decimal";

/** The stored value as the API and CLI show it. */
export function showValue(
  { settings, type }: Pick<Rules, "type" | "settings">,
  stored: Stored | undefined,
): Shown {
  if (stored === null || stored === undefined) return null;
  if (type === "integer") return Number(stored);
  if (type === "decimal") return showDecimal(Number(stored), settings.scale ?? DECIMAL.scale);
  if (type === "timestamp") return new Date(Number(stored)).toISOString();
  if (type === "checkbox") return Number(stored) === 1;
  return String(stored);
}
