/** Longest name of a file or folder, in characters. */
export const NAME_MAX = 255;
/** Longest name of a drive, in characters. */
export const DRIVE_NAME_MAX = 80;

const MAX_FILE_MIB = 25;
/** Largest file a drive takes, in bytes. */
export const MAX_FILE_BYTES = MAX_FILE_MIB * 1024 * 1024;

/** How many folders deep a file or folder may sit. */
export const MAX_DEPTH = 24;

/** How many Shared Drives one agent can own. */
export const MAX_SHARED_DRIVES_PER_AGENT = 50;
