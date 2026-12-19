/** Void's catch-all does not match the bare /api/tasks, so it answers here too. */
export { DELETE, GET, PATCH, POST, PUT } from "./tasks/[...path]";
