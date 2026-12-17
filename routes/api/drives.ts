/** Void's catch-all (drives/[...path]) does not match the bare /api/drives (the list of drives), so it answers here too. */
export { DELETE, GET, PATCH, POST, PUT } from "./drives/[...path]";
