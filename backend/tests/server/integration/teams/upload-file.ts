import type { Person } from "../../../support/teams-world";

/** Uploads a small file to the top of a drive, as the agent it belongs to. */
export async function uploadFile(owner: Person, drive: string, name: string): Promise<void> {
  const { request } = await import("../../../support/app");
  const response = await request(`/v1/drives/${drive}/files?name=${name}`, {
    bearer: owner.key,
    method: "POST",
    body: new TextEncoder().encode("hi"),
    headers: { "content-type": "application/octet-stream" },
  });
  if (response.status !== 201) throw new Error(`${name} was not uploaded: ${response.status}`);
}
