import { request } from "../../../support/app";
import { searchOutput } from "../../../support/search-output";
import type { Person } from "../../../support/teams-world";

type SearchFile = { name: string; text: string; parent?: string };
/** Upload a text fixture and require the node id returned by the real Drive route. */
export async function upload(
  who: Person,
  driveId: string,
  { name, text, parent }: SearchFile,
): Promise<string> {
  const reply = await request(
    `/v1/drives/${driveId}/files?name=${encodeURIComponent(name)}${parent ? `&parent=${parent}` : ""}`,
    { bearer: who.key, method: "POST", body: text, headers: { "content-type": "text/plain" } },
  );
  return searchOutput.resourceId({ data: await reply.json() }, "node");
}
