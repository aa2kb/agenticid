/** The values an animation passes through, when (0 to 1 of its duration) and how long it takes. */
export type Steps = { values: (string | number)[]; times: number[]; seconds: number };

const EASING = "0.4 0 0.2 1";

/** One animation that plays once and holds its last value. */
export function playOnce(
  attribute: "ry" | "translate" | "rotate" | "scale",
  { values, times, seconds }: Steps,
): string {
  const easings = times.slice(1).map(() => EASING);
  const common = `values="${values.join(";")}" keyTimes="${times.join(";")}" dur="${seconds}s" fill="freeze" calcMode="spline" keySplines="${easings.join(";")}"`;
  return attribute === "ry"
    ? `<animate attributeName="ry" ${common}/>`
    : `<animateTransform attributeName="transform" type="${attribute}" ${common}/>`;
}
