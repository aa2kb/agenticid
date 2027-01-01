type Refusal = { status: number; code: string; message: string };

/** The error a call was refused with; fails the test when the call succeeds. */
export async function refusal(pending: PromiseLike<unknown>): Promise<Refusal> {
  const [result] = await Promise.allSettled([pending]);
  if (result.status === "fulfilled") throw new Error("should have been refused");
  return result.reason as Refusal;
}
