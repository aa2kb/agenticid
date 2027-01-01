/** A timed event in Dubai, with each test choosing its own overrides. */
export function event(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: "Standup",
    start: "2026-12-14T09:00:00+04:00",
    end: "2026-12-14T09:30:00+04:00",
    ...extra,
  };
}
