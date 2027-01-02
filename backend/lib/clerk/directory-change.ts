import type { directoryWrite } from "../directory/directory-write";

/** One change to the directory, made inside the transaction that `directoryWrite` opens. */
export type DirectoryChange = Parameters<typeof directoryWrite<unknown>>[0];
