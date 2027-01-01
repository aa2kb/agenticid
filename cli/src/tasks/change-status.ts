import type { Task } from "@/lib/api/operations";

import type { OperationAnswer } from "../api/operation-input";
import { request } from "../api/request";
import { readArgument } from "../flags/read-argument";
import { readOwner } from "../planning/read-owner";
import type { Context } from "../types";

/** Moves the task a command works on to another status. */
export async function changeStatus(
  context: Context,
  status: Task["status"],
): Promise<OperationAnswer<"PATCH /v1/tasks/{id}">> {
  return request(context, "PATCH /v1/tasks/{id}", {
    path: { id: readArgument(context, 0) },
    query: readOwner(context),
    body: { status },
  });
}
