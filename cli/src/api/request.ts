import type { Context } from "../types";
import type { OperationAnswer, OperationInput, OperationName } from "./operation-input";
import { requestUnchecked } from "./request-unchecked";

/** Calls one API operation and returns its answer. The types come from the API's own description. */
export async function request<Name extends OperationName>(
  context: Context,
  name: Name,
  input: OperationInput<Name>,
): Promise<OperationAnswer<Name>> {
  return requestUnchecked(context, name, input);
}
