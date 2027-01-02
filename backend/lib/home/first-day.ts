import { DAY_MS } from "@/lib/console/stats";

/** The first moment of the `days` UTC days ending `today`. */
export const firstDay = (today: number, days: number): Date =>
  new Date((today - days + 1) * DAY_MS);
