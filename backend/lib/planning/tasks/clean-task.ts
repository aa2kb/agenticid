import { isDay } from "@/lib/planning/is-day";

import { invalidField } from "../invalid-field";
import { cleanLine } from "./clean-line";
import { TASK_NOTES_MAX, TASK_TITLE_MAX } from "./rules";

function notes(raw: string): string {
  const text = raw.trim();
  if (text.length > TASK_NOTES_MAX) {
    throw invalidField("notes", `At most ${TASK_NOTES_MAX} characters`);
  }
  return text;
}

function dueDate(day: string | null): string | null {
  if (!day) return null;
  if (!isDay(day)) throw invalidField("dueDate", "Use a day, such as 2026-12-14");
  return day;
}

/** What was sent for a task's fields, as it is stored; each gives a 400 that names its field. */
export const cleanTask = {
  title: (raw: string): string =>
    cleanLine(raw, { field: "title", max: TASK_TITLE_MAX, empty: "Enter a task title" }),
  notes,
  dueDate,
} as const;
