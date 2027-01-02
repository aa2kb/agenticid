import type { PreparedCall, ToolDefinition } from "./tool";

/** Checks the arguments of a call against the tool's own schema. */
export function prepareCall<Input>(
  { input, run }: Pick<ToolDefinition<Input>, "input" | "run">,
  args: unknown,
): PreparedCall {
  const parsed = input.safeParse(args);
  if (parsed.success) return { run: async (actor) => run(actor, parsed.data) };
  const [issue] = parsed.error.issues;
  const problem = [issue?.path.join("."), issue?.message].filter(Boolean).join(": ");
  return { problem: problem || "Invalid input" };
}
