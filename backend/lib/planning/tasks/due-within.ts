type DueRange = { from?: string | undefined; to?: string | undefined };

/** Whether a due date lies in the range, both days included. Without a range every task fits, also one without a due date. */
export function dueWithin(dueDate: string | null, { from, to }: DueRange): boolean {
  if (from && (!dueDate || dueDate < from)) return false;
  return !to || (dueDate !== null && dueDate <= to);
}
