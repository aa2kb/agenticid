import { z } from "@hono/zod-openapi";

import type { Mount } from "../../api/mounted-route";
import { json } from "../../api/route";
import { branches } from "../branches";
import { fileContent } from "../file-content";
import { listFiles } from "../list-files";
import { readFile } from "../read-file";
import { fileQuery, filesQuery, repoParam } from "../request-schemas";
import { branchSchema, fileSchema, filesSchema } from "../schemas";
import { INVALID, repoRoute, STORAGE } from "./repo-route";
import type { RepoApi } from "./repo-route";
import { requester } from "./requester";

const branchList = z.object({ branches: z.array(branchSchema) });
const BYTES = {
  description: "Opaque file bytes",
  content: { "application/octet-stream": { schema: z.string().openapi({ format: "binary" }) } },
};

function addBranches(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "get",
      path: "/{id}/branches",
      summary: "Branches (Read)",
      request: { params: repoParam },
      responses: {
        200: json(branchList, "Branches, the default branch first"),
        ...STORAGE,
      },
    }),
    async (c) => c.json({ branches: await branches(requester(c), c.req.valid("param").id) }, 200),
  );
}

function addFolder(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "get",
      path: "/{id}/files",
      summary: "The files of a folder, at a branch or commit (Read)",
      request: { params: repoParam, query: filesQuery },
      responses: { 200: json(filesSchema, "Folders first"), ...INVALID, ...STORAGE },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      return c.json(await listFiles(requester(c), id, c.req.valid("query")), 200);
    },
  );
}

function addContent(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "get",
      path: "/{id}/content",
      summary: "Stream a repository file, optionally with a byte Range (Read)",
      request: { params: repoParam, query: fileQuery },
      responses: {
        200: BYTES,
        206: BYTES,
        416: { description: "Unsatisfiable byte range" },
        ...INVALID,
        ...STORAGE,
      },
    }),
    async (c) => {
      const wanted = { ...c.req.valid("query"), range: c.req.header("range") };
      return fileContent(requester(c), c.req.valid("param").id, wanted);
    },
  );
}

function addFile(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "get",
      path: "/{id}/file",
      summary: "Read a file (Read)",
      request: { params: repoParam, query: fileQuery },
      responses: {
        200: json(z.object({ file: fileSchema }), "The file"),
        ...INVALID,
        ...STORAGE,
      },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      return c.json({ file: await readFile(requester(c), id, c.req.valid("query")) }, 200);
    },
  );
}

/** Reading branches and files. */
export function addFiles(api: RepoApi, mount: Mount): void {
  addBranches(api, mount);
  addFolder(api, mount);
  addContent(api, mount);
  addFile(api, mount);
}
