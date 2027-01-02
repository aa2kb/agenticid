import { z } from "@hono/zod-openapi";

import { body } from "../../api/body";
import { json } from "../../api/json";
import type { Mount } from "../../api/mounted-route";
import { sharingSchema } from "../../workspace/sharing";
import { withSharing } from "../../workspace/with-sharing";
import { connection } from "../connection";
import { createRepo } from "../create-repo";
import { getRepo } from "../get-repo";
import { listRepos } from "../list-repos";
import { listQuery, repoParam } from "../request-schemas";
import { connectionSchema, repoInput, repoSchema } from "../schemas";
import { INVALID, repoRoute, STORAGE } from "./repo-route";
import type { RepoApi } from "./repo-route";
import { requester } from "./requester";

const originOf = (url: string): string => new URL(url).origin;
const sharedRepos = z.array(repoSchema.extend({ sharing: sharingSchema }));

function addList(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "get",
      path: "",
      summary: "The repositories you own or that are shared with you",
      request: { query: listQuery },
      responses: { 200: json(z.object({ repositories: sharedRepos }), "Repositories") },
    }),
    async (c) => {
      const who = requester(c);
      const found = await listRepos(who, originOf(c.req.url), c.req.valid("query").scope);
      return c.json({ repositories: await withSharing("repo", who.workspaceId, found) }, 200);
    },
  );
}

function addCreate(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "post",
      path: "",
      summary: "Create a repository",
      description:
        "The repository is empty, private to you, and you are its owner. There is no limit on how many you create.",
      request: { body: body(repoInput) },
      responses: {
        201: json(z.object({ repository: repoSchema }), "The new repository"),
        ...INVALID,
        ...STORAGE,
      },
    }),
    async (c) => {
      const created = await createRepo(requester(c), originOf(c.req.url), c.req.valid("json"));
      return c.json({ repository: created }, 201);
    },
  );
}

function addGet(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "get",
      path: "/{id}",
      summary: "One repository (Read)",
      request: { params: repoParam },
      responses: { 200: json(z.object({ repository: repoSchema }), "The repository") },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      return c.json({ repository: await getRepo(requester(c), originOf(c.req.url), id) }, 200);
    },
  );
}

function addConnection(api: RepoApi, mount: Mount): void {
  api.openapi(
    repoRoute(mount, {
      method: "get",
      path: "/{id}/connection",
      summary: "How to connect with Git (Read)",
      request: { params: repoParam },
      responses: {
        200: json(z.object({ connection: connectionSchema }), "The remote and how to authenticate"),
      },
    }),
    async (c) => {
      const { id } = c.req.valid("param");
      return c.json({ connection: await connection(requester(c), originOf(c.req.url), id) }, 200);
    },
  );
}

/** Listing, creating and opening repositories. */
export function addRepositories(api: RepoApi, mount: Mount): void {
  addList(api, mount);
  addCreate(api, mount);
  addGet(api, mount);
  addConnection(api, mount);
}
