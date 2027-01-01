type Value = string | number | boolean | undefined;

/** Options as flags of a CLI command: `--key value`, `--key` for true, and nothing for an option that is off or not given. */
export function cliFlags(options: Readonly<Record<string, Value>>): string[] {
  return Object.entries(options).flatMap(([key, value]) => {
    if (value === undefined || value === false) return [];
    return value === true ? [`--${key}`] : [`--${key}`, String(value)];
  });
}
