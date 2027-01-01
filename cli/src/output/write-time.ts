/** Writes an ISO time for a person: to the minute, in UTC. */
export function writeTime(time: string): string {
  return time.replace("T", " ").replace(/:\d\d(?:\.\d+)?Z$/u, "Z");
}
