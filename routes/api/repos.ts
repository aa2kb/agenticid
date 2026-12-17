/** Void's catch-all (repos/[...path]) does not match the bare /api/repos (the list of repositories), so it answers here too. */
export { DELETE, GET, PATCH, POST, PUT } from "./repos/[...path]";
