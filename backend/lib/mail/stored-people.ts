import { jsonList } from "../json-list";
import { isRecord } from "../shared/is-record";

export type MailPerson = { address: string; name: string };

/** The people of a stored recipient list (`to_json`, `cc_json`). An entry without an address is left out. */
export function storedPeople(json: string): MailPerson[] {
  return jsonList(json).flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.address !== "string") return [];
    return [{ address: entry.address, name: typeof entry.name === "string" ? entry.name : "" }];
  });
}
