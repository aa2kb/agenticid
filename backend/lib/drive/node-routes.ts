import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import { mountedRoute } from "../api/mounted-route";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { whoOf } from "../databases/who-of";
import { checkFileSize } from "./check-file-size";
import { createFolder } from "./create-folder";
import { fileInfo } from "./file-info";
import { fileResponse } from "./file-response";
import { listNodes } from "./list-nodes";
import {
  createFolderOperation,
  fileContentOperation,
  fileInfoOperation,
  listNodesOperation,
  uploadFileOperation,
} from "./node-operations";
import { readFile } from "./read-file";
import { unsatisfiable } from "./unsatisfiable";
import { uploadFile } from "./upload-file";

/** The routes of a drive's folders and files: list, add, read and download. */
export function nodeRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, listNodesOperation), async (c) => {
      const { parent: parentId, ...page } = c.req.valid("query");
      const { id } = c.req.valid("param");
      return c.json(await listNodes(whoOf(c.var.actor), id, { parentId, ...page }), 200);
    })
    .openapi(mountedRoute(mount, createFolderOperation), async (c) => {
      const { id } = c.req.valid("param");
      const node = await createFolder(whoOf(c.var.actor), id, c.req.valid("json"));
      return c.json({ node }, 201);
    })
    .openapi(mountedRoute(mount, uploadFileOperation), async (c) => {
      // The declared size refuses a large file before its bytes are read.
      checkFileSize(Number(c.req.header("content-length") ?? 0));
      const { name, parent: parentId } = c.req.valid("query");
      const upload = { parentId, name, bytes: await c.req.arrayBuffer() };
      const node = await uploadFile(whoOf(c.var.actor), c.req.valid("param").id, upload);
      return c.json({ node }, 201);
    })
    .openapi(mountedRoute(mount, fileInfoOperation), async (c) => {
      const { id, nodeId } = c.req.valid("param");
      return c.json({ node: await fileInfo(whoOf(c.var.actor), id, nodeId) }, 200);
    })
    .openapi(mountedRoute(mount, fileContentOperation), async (c) => {
      const { id: driveId, nodeId } = c.req.valid("param");
      const download = Boolean(c.req.valid("query").download);
      const range = c.req.header("range");
      const file = await readFile(whoOf(c.var.actor), { driveId, nodeId, range, download });
      return "unsatisfiable" in file ? unsatisfiable(file.unsatisfiable) : fileResponse(file);
    });
}
