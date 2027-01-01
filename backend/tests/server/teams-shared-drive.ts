import { api } from "../support/teams-world";
import type { Person } from "../support/teams-world";
import { read } from "./teams-response";

/** A Shared Drive owned by `owner` with one file. */
export async function sharedDrive(owner: Person, name = "Research"): Promise<string> {
  const id = read.drive(await api(owner, "POST", "/v1/drives", { name })).id;
  const { request } = await import("../support/app");
  await request(`/v1/drives/${id}/files?name=a.txt`, {
    bearer: owner.key,
    method: "POST",
    body: new TextEncoder().encode("hi"),
    headers: { "content-type": "application/octet-stream" },
  });
  return id;
}
