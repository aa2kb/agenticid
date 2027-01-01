import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../../api/invalid";
import { mountedRoute } from "../../api/mounted-route";
import type { Mount } from "../../api/mounted-route";
import type { ApiEnv } from "../../api/route";
import { createTask } from "../tasks/create-task";
import { deleteTask } from "../tasks/delete-task";
import { getTask } from "../tasks/get-task";
import { listTasks } from "../tasks/list-tasks";
import { updateTask } from "../tasks/update-task";
import { CREATE_TASK, DELETE_TASK, GET_TASK, LIST_TASKS, UPDATE_TASK } from "./task-operations";

/** The tasks of the lists an agent may open: finding, adding, changing and deleting them. */
export function taskRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, LIST_TASKS), async (c) =>
      c.json(await listTasks(c.var.caller, c.req.valid("query")), 200),
    )
    .openapi(mountedRoute(mount, CREATE_TASK), async (c) => {
      const { agent } = c.req.valid("query");
      return c.json({ task: await createTask(c.var.caller, c.req.valid("json"), agent) }, 201);
    })
    .openapi(mountedRoute(mount, GET_TASK), async (c) => {
      const target = { ...c.req.valid("param"), ...c.req.valid("query") };
      return c.json({ task: await getTask(c.var.caller, target) }, 200);
    })
    .openapi(mountedRoute(mount, UPDATE_TASK), async (c) => {
      const target = { ...c.req.valid("param"), ...c.req.valid("query") };
      return c.json({ task: await updateTask(c.var.caller, target, c.req.valid("json")) }, 200);
    })
    .openapi(mountedRoute(mount, DELETE_TASK), async (c) => {
      const target = { ...c.req.valid("param"), ...c.req.valid("query") };
      return c.json(await deleteTask(c.var.caller, target), 200);
    });
}
