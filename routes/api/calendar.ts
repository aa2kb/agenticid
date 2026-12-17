/** Void's catch-all does not match the bare /api/calendar, so it answers here too. */
export { DELETE, GET, PATCH, POST, PUT } from "./calendar/[...path]";
