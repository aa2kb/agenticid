/** Fail at the missing captured email, guest or test surface. */
export function required<Value>(value: Value | undefined): Value {
  if (value === undefined) throw new Error("Missing calendar invitation fixture");
  return value;
}
