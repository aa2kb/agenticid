const DAY = 86_400;

/** How long a Git token may live, in seconds. */
export const TOKEN_TTL = { min: 60, max: 90 * DAY, default: DAY };
