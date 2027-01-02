const DATA_PATH = /^\/v1\/(me\/(messages|threads)|drives|repos|databases|items|search)(\/|$)/;

/** Whether the path reads data that an Admin may also read for another agent (`?agent=`). */
export const dataPath = (path: string): boolean => DATA_PATH.test(path);
