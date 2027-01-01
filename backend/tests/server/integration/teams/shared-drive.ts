import { api } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";
import { read } from "./response";
import { uploadFile } from "./upload-file";

/** A Shared Drive owned by `owner` with one file. */
export async function sharedDrive(owner: Person, name = "Research"): Promise<string> {
  const id = read.drive(await api(owner, "POST", "/v1/drives", { name })).id;
  await uploadFile(owner, id, "a.txt");
  return id;
}
