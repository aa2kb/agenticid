import { DAY_MS, dayOf } from "@/lib/planning/time";

/** The last day an all-day event covers; it is stored with the instant after it, when the next day starts. */
export const lastDay = (endsAt: Date): string => dayOf(new Date(endsAt.getTime() - DAY_MS));
