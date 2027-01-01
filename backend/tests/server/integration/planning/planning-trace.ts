import type { PlanningSurface } from "../../../support/planning-surfaces";
import type { Outcome } from "../../../support/teams-world";
import { seedWorld } from "../../../support/teams-world";

const idPattern = /^(ev|ce|tk|tl|ag|team|ws|tm|key|mb|inv)_[A-Za-z0-9_-]{12,}$/;

/** A single result on either surface, retaining even undocumented fields. */
export type Step = { step: string; ok: boolean; code: string | null; data: unknown };

/** The workspace, API or CLI implementation and recorder for one scenario. */
export type Scenario = Awaited<ReturnType<typeof planningTrace>>;

function normalizer(suffix: string): (value: unknown, key?: string) => unknown {
  const seen = new Map<string, string>();
  function placeholder(value: string): string {
    const existing = seen.get(value);
    if (existing !== undefined) return existing;
    const next = `<id${seen.size + 1}>`;
    seen.set(value, next);
    return next;
  }
  function normalize(value: unknown, key = ""): unknown {
    if (Array.isArray(value)) return value.map((item: unknown) => normalize(item, key));
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).map(([field, entry]) => [field, normalize(entry, field)]),
      );
    }
    if (typeof value !== "string") return value;
    return normalizeString(value, key);
  }

  function normalizeString(value: string, key: string): string {
    const text = value.split(suffix).join("W");
    if (key.endsWith("At") && /^\d{4}-\d\d-\d\dT/.test(text)) return "<time>";
    if (text.includes("/") && /^(https?:\/\/|[a-z]+\/)/.test(text)) {
      return text
        .split("/")
        .map((part) => (idPattern.test(part) ? placeholder(part) : part))
        .join("/");
    }
    if (idPattern.test(text) || /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(text)) return placeholder(text);
    return text;
  }
  return normalize;
}

type Recorder = (step: string, pending: Promise<Outcome>) => Promise<Outcome>;

/** Record complete responses in call order with only the workspace, record IDs and write times normalized. */
export async function planningTrace(surface: PlanningSurface): Promise<{
  world: Awaited<ReturnType<typeof seedWorld>>;
  surface: PlanningSurface;
  run: Recorder;
  trace: Step[];
}> {
  const world = await seedWorld();
  const normalize = normalizer(world.suffix);
  const trace: Step[] = [];
  const recordStep: Recorder = async (step, pending) => {
    const outcome = await pending;
    trace.push({ step, code: outcome.code, ok: outcome.ok, data: normalize(outcome.data) });
    return outcome;
  };
  return { world, surface, run: recordStep, trace };
}
