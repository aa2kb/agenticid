import type { Role } from "./model";

const RANK: Record<Role, number> = { read: 1, write: 2, owner: 3 };

/** Whether `role` allows everything that `needed` allows. */
export const atLeast = (role: Role, needed: Role): boolean => RANK[role] >= RANK[needed];
