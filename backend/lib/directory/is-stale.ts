/** When Clerk last changed a record, and whether it deleted it. */
type Revision = { clerkUpdatedAt: Date; deletedAt: Date | null };

/** Whether a change says nothing new: the saved record is deleted, newer, or the same. A deletion wins a tie. */
export function isStale(saved: Revision, next: Revision): boolean {
  if (saved.deletedAt || saved.clerkUpdatedAt > next.clerkUpdatedAt) return true;
  return !next.deletedAt && saved.clerkUpdatedAt.getTime() === next.clerkUpdatedAt.getTime();
}
