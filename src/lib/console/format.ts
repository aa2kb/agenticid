/** Deterministic formatting (UTC, fixed month names), so the server render and the browser render are identical. */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const two = (n: number) => String(n).padStart(2, "0");

export function formatTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${two(d.getUTCHours())}:${two(d.getUTCMinutes())} UTC`;
}

/** A size as a number and its unit, so Home can count up to the number. */
export function sizeParts(bytes: number): { value: number; decimals: number; unit: string } {
  if (bytes < 1024) return { value: bytes, decimals: 0, unit: "B" };
  if (bytes < 1024 * 1024) return { value: Math.round(bytes / 1024), decimals: 0, unit: "KB" };
  if (bytes < 1024 * 1024 * 1024) return { value: bytes / (1024 * 1024), decimals: 1, unit: "MB" };
  return { value: bytes / (1024 * 1024 * 1024), decimals: 1, unit: "GB" };
}

export function formatSize(bytes: number): string {
  const { value, decimals, unit } = sizeParts(bytes);
  return `${value.toFixed(decimals)} ${unit}`;
}

/** An audit action such as "message.received" as words: "Message received". On screen a workspace is a team. */
export function actionLabel(action: string): string {
  const words = action.replace(/[._]+/g, " ").replace(/\bapi\b/g, "API").replace(/\bworkspace\b/g, "team");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
