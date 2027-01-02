/** A stored decimal as text: the whole number divided by 10^scale, exactly. */
export function showDecimal(stored: number, scale: number): string {
  const digits = String(Math.abs(stored)).padStart(scale + 1, "0");
  const point = digits.length - scale;
  const fraction = scale > 0 ? `.${digits.slice(point)}` : "";
  return `${stored < 0 ? "-" : ""}${digits.slice(0, point)}${fraction}`;
}
