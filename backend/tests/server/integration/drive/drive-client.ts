import { request } from "../../../support/app";
import { DriveReply } from "./drive-reply";
import type { Person } from "./seed-drive-workspace";

type Call = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE" | undefined;
  body?: unknown;
  bytes?: Uint8Array | undefined;
  headers?: Record<string, string> | undefined;
};

async function call(
  key: string | undefined,
  path: string,
  { method = "GET", body, bytes, headers = {} }: Call = {},
): Promise<DriveReply> {
  const sent = bytes ?? (body === undefined ? undefined : JSON.stringify(body));
  const response = await request(path, {
    method: method === "GET" ? undefined : method,
    bearer: key,
    body: sent,
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
  });
  return DriveReply.read(response);
}

const upload = (
  key: string,
  driveId: string,
  { name, content, parent }: { name: string; content: string | Uint8Array; parent?: string },
): Promise<DriveReply> =>
  call(
    key,
    `/v1/drives/${driveId}/files?name=${encodeURIComponent(name)}${parent ? `&parent=${parent}` : ""}`,
    {
      method: "POST",
      bytes: typeof content === "string" ? new TextEncoder().encode(content) : content,
      headers: { "content-type": "application/octet-stream" },
    },
  );
const shared = async (person: Person, name = "Research"): Promise<string> =>
  (await call(person.key, "/v1/drives", { method: "POST", body: { name } })).drive.id;
const myDrive = async (person: Person): Promise<string> =>
  (await call(person.key, "/v1/drives")).drives[0].id;
const grant = (
  owner: Person,
  driveId: string,
  {
    subjectId,
    role,
    subjectType = "agent",
  }: { subjectId: string; role: "viewer" | "editor"; subjectType?: "agent" | "team" },
): Promise<DriveReply> =>
  call(owner.key, `/v1/drives/${driveId}/grants`, {
    method: "PUT",
    body: { subjectType, subjectId, role },
  });

/** Drive requests with an agent key, including binary uploads and access grants. */
export const driveClient = { call, shared, myDrive, grant, upload } as const;
