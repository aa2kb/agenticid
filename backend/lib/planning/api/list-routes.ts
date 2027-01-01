import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../../api/invalid";
import { mountedRoute } from "../../api/mounted-route";
import type { Mount } from "../../api/mounted-route";
import type { ApiEnv } from "../../api/route";
import { createList } from "../tasks/create-list";
import { deleteList } from "../tasks/delete-list";
import { getList } from "../tasks/get-list";
import { listLists } from "../tasks/list-lists";
import { listShareTargets } from "../tasks/list-share-targets";
import { renameList } from "../tasks/rename-list";
import {
  CREATE_TASK_LIST,
  DELETE_TASK_LIST,
  GET_TASK_LIST,
  LIST_SHARE_TARGETS,
  LIST_TASK_LISTS,
  RENAME_TASK_LIST,
} from "./list-operations";

/** The task lists an agent may open, and the teams it may share one with. */
export function listRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, LIST_TASK_LISTS), async (c) =>
      c.json(await listLists(c.var.caller, c.req.valid("query")), 200),
    )
    .openapi(mountedRoute(mount, CREATE_TASK_LIST), async (c) => {
      const { agent } = c.req.valid("query");
      return c.json({ list: await createList(c.var.caller, c.req.valid("json"), agent) }, 201);
    })
    .openapi(mountedRoute(mount, LIST_SHARE_TARGETS), async (c) =>
      c.json(await listShareTargets(c.var.caller, c.req.valid("query")), 200),
    )
    .openapi(mountedRoute(mount, GET_TASK_LIST), async (c) => {
      const target = { ...c.req.valid("param"), ...c.req.valid("query") };
      return c.json({ list: await getList(c.var.caller, target) }, 200);
    })
    .openapi(mountedRoute(mount, RENAME_TASK_LIST), async (c) => {
      const target = { ...c.req.valid("param"), ...c.req.valid("query") };
      return c.json({ list: await renameList(c.var.caller, target, c.req.valid("json")) }, 200);
    })
    .openapi(mountedRoute(mount, DELETE_TASK_LIST), async (c) => {
      const target = { ...c.req.valid("param"), ...c.req.valid("query") };
      return c.json(await deleteList(c.var.caller, target), 200);
    });
}
