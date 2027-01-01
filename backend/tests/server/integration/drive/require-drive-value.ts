/** Fail at the lookup if the requested fixture or stored row is absent. */
export function requireDriveValue<Value>(value: Value | undefined): Value {
  if (value === undefined) throw new Error("Missing expected Drive test value");
  return value;
}
