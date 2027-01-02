import type { Rule } from "./routing-rule";

/** The one literal address a rule takes mail for, in lower case; undefined for any other kind of rule. */
export function addressOf({ matchers }: Rule): string | undefined {
  const [matcher] = matchers;
  if (matchers.length !== 1 || matcher?.type !== "literal" || matcher.field !== "to") {
    return undefined;
  }
  return matcher.value?.toLowerCase();
}
