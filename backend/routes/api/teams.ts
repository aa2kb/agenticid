/** Void's catch-all does not match the bare /api/teams, so it answers here too. */
export { DELETE, GET, PATCH, POST, PUT } from "./teams/[...path]";
