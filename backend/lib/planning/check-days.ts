import { isDay } from "@/lib/planning/is-day";

import { invalidField } from "./invalid-field";

/** 400 for the first field that is set to something else than a real day. */
export function checkDays(fields: Readonly<Record<string, string | undefined>>): void {
  for (const [field, value] of Object.entries(fields)) {
    if (value && !isDay(value)) throw invalidField(field, "Use a day, such as 2026-12-14");
  }
}
