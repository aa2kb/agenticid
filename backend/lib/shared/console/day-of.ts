import { DAY_MS } from "./stats";

/** The UTC day a time falls on, counted from 1970. */
export const dayOf = (time: number): number => Math.floor(time / DAY_MS);
