import type { Rules, Shown } from "./field-def";

/** A value as the console's grid shows it (select options by label, timestamps in the browser's own zone). */
export function displayValue(
  { settings, type }: Pick<Rules, "type" | "settings">,
  shown: Shown,
): string {
  if (shown === null) return "";
  if (type === "checkbox") return shown === true ? "Yes" : "No";
  if (type === "single_select") {
    return settings.options?.find((option) => option.key === shown)?.label ?? String(shown);
  }
  if (type === "timestamp") return new Date(String(shown)).toLocaleString();
  return String(shown);
}
