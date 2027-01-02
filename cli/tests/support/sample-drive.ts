import type { Answers } from "./create-fake-api";

const owner = { id: "ag_1", name: "Ada" };
const drive = {
  id: "drv_1",
  kind: "shared",
  name: "Research",
  role: "owner",
  owner,
  storage: "ready",
  createdAt: 1,
  updatedAt: 2,
};
const node = {
  id: "nd_1",
  kind: "file",
  name: "a.txt",
  parentId: null,
  contentType: "text/plain",
  size: 3,
  createdBy: "ag_1",
  createdAt: 1,
  updatedAt: 2,
};
const finance = { id: "tm_1", name: "Finance" };
const teamGrant = {
  id: "gr_1",
  subject: { type: "team", ...finance },
  role: "viewer",
  createdAt: 1,
};
const agentGrant = {
  id: "gr_1",
  subject: { type: "agent", id: "ag_2", name: "Bob" },
  role: "editor",
  createdAt: 1,
};

/** Drives, folders and files. */
const itemAnswers: Answers = {
  "GET /v1/drives": {
    body: { drives: [{ ...drive, id: "drv_0", kind: "private", name: "My Drive" }, drive] },
  },
  "POST /v1/drives": { status: 201, body: { drive } },
  "GET /v1/drives/drv_1": { body: { drive } },
  "PATCH /v1/drives/drv_1": { body: { drive: { ...drive, name: "Market" } } },
  "POST /v1/drives/drv_1/provision": { body: { drive } },
  "GET /v1/drives/drv_1/nodes": { body: { folder: null, path: [], items: [node], next: null } },
  "POST /v1/drives/drv_1/folders": {
    status: 201,
    body: { node: { ...node, kind: "folder", name: "Reports" } },
  },
  "POST /v1/drives/drv_1/files": { status: 201, body: { node } },
  "GET /v1/drives/drv_1/files/nd_1": { body: { node } },
  "GET /v1/drives/drv_1/files/nd_1/content": { bytes: new Uint8Array([104, 105]) },
};

/** Who can open a drive, and the agents and teams to share it with. */
const sharingAnswers: Answers = {
  "GET /v1/drives/drv_1/grants": { body: { owner, grants: [teamGrant] } },
  "PUT /v1/drives/drv_1/grants": { body: { grant: agentGrant } },
  "DELETE /v1/drives/drv_1/grants/gr_1": { body: { removed: true } },
  "GET /v1/drives/drv_1/candidates": {
    body: {
      agents: [{ id: "ag_2", name: "Bob", slug: "bob" }],
      teams: [{ ...finance, kind: "custom", label: "Finance" }],
    },
  },
  "POST /v1/drives/drv_1/transfer": { body: { drive: { ...drive, role: "editor" } } },
  "GET /v1/agents?q=bob&limit=200": {
    body: { agents: [{ id: "ag_2", slug: "bob", address: "bob.acme@mail.agenticid.cloud" }] },
  },
  "GET /v1/teams?q=Finance&status=all&limit=100": { body: { teams: [finance] } },
  "GET /v1/teams?q=All+Agents&status=all&limit=100": {
    body: { teams: [{ id: "tm_all_1", name: "All Agents", kind: "all_agents" }] },
  },
};

/** A shared drive with one file, seen by its owner. */
export const driveAnswers: Answers = { ...itemAnswers, ...sharingAnswers };
