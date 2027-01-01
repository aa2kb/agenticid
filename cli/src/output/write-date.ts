import { writeTime } from "./write-time";

/** Writes a time in milliseconds for a person, or nothing when there is none. */
export function writeDate(milliseconds: number | null): string {
  return milliseconds === null ? "" : writeTime(new Date(milliseconds).toISOString());
}
