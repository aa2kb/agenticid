/** Writes a number with its noun, such as `1 task` or `3 tasks`. */
export function countNoun(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
