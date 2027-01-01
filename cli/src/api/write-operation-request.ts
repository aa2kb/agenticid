import type { ApiRequest } from "./api-request";
import type { OperationName, PlainInput } from "./operation-input";
import { writeQuery } from "./write-query";

/** Writes the request for an operation: its path filled in, with the query behind it. */
export function writeOperationRequest(name: OperationName, input: PlainInput): ApiRequest {
  const { path: parts = {}, query = {}, body, bytes, key } = input;
  const values = new Map(Object.entries<string>({ ...parts }));
  const [method = "", template = ""] = name.split(" ");
  const path = template.replaceAll(/\{(?<part>\w+)\}/gu, (_, part: string) =>
    encodeURIComponent(values.get(part) ?? ""),
  );
  return { method, path: `${path}${writeQuery(query)}`, body, bytes, key };
}
