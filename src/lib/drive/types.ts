/** The Drive API's shapes as the console reads them (src/server/drive/schemas.ts is the contract). */
export type DriveRole = "owner" | "editor" | "viewer";
export type GrantRole = "viewer" | "editor";
export type Storage = "ready" | "provisioning" | "failed";

export type Drive = {
  id: string;
  kind: "private" | "shared";
  name: string;
  role: DriveRole;
  owner: { id: string; name: string };
  storage: Storage;
  createdAt: number | string;
  updatedAt: number | string;
};

export type DriveNode = {
  id: string;
  kind: "folder" | "file";
  name: string;
  parentId: string | null;
  contentType: string | null;
  size: number | null;
  createdBy: string;
  createdAt: number | string;
  updatedAt: number | string;
};

export type Listing = { folder: DriveNode | null; path: DriveNode[]; items: DriveNode[]; next: string | null };

export type Grant = {
  id: string;
  subject: { type: "agent" | "team"; id: string; name: string };
  role: GrantRole;
  createdAt: number | string;
};

export type Grants = { owner: { id: string; name: string }; grants: Grant[] };
export type Candidates = { agents: { id: string; name: string; slug: string }[]; teams: { id: string; name: string; kind?: "custom" | "all_agents"; label?: string }[] };

export type ViewMode = "grid" | "list" | "column";

/** Where the person is: the list of Shared Drives, or a folder (null: the top) of one drive. */
export type Place = { kind: "directory" } | { kind: "drive"; driveId: string; folderId: string | null };
