/** Require a captured outbound message, stored row or seeded test identity. */
export function required<Value>(value: Value | undefined): Value {
  if (value === undefined) throw new Error("Missing expected mail fixture");
  return value;
}
