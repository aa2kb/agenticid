/** Void's catch-all does not match the bare /api/invitations, so it answers here too. */
export { DELETE, GET, PATCH, POST, PUT } from "./invitations/[...path]";
