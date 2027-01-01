import type { Context } from "../types";
import type { OperationAnswer, OperationName, PlainInput } from "./operation-input";
import { writeOperationRequest } from "./write-operation-request";

/** Calls one API operation with input that only the API checks, such as JSON a person typed. */
export async function requestUnchecked<Name extends OperationName>(
  context: Context,
  name: Name,
  input: PlainInput,
): Promise<OperationAnswer<Name>>;
/** Sends the request and returns what the API answers. The type of the answer comes from the API's own description. */
export async function requestUnchecked(
  context: Context,
  name: OperationName,
  input: PlainInput,
): Promise<unknown> {
  const response = await context.send(writeOperationRequest(name, input));
  const answer: unknown = await response.json();
  return answer;
}
