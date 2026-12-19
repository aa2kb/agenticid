/** Void's catch-all (databases/[...path]) does not match the bare /api/databases (the list of databases), so it answers here too. */
export { DELETE, GET, PATCH, POST, PUT } from "./databases/[...path]";
