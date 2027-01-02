/** GitHub-hosted runner images. */
const HOSTED_LABEL = /^(ubuntu|windows|macos)-[\w.-]+$/u;

/** Labels in a `runs-on` value: a single label, a flow list or a quoted label. */
function listLabels(value: string): readonly string[] {
  return value
    .replaceAll(/^\[|\]$/gu, "")
    .split(",")
    .map((label) => label.trim().replaceAll(/^["']|["']$/gu, ""))
    .filter(Boolean);
}

/** Says what is wrong with a `runs-on` value, or undefined for a GitHub-hosted runner. */
export function findRunnerProblem(value: string): string | undefined {
  const labels = listLabels(value);
  const other = labels.length === 0 ? value : labels.find((label) => !HOSTED_LABEL.test(label));
  if (other === undefined) return undefined;
  return `runs-on is "${other}": every job runs on a GitHub-hosted runner (\`ubuntu-latest\` for Linux), never a third-party or self-hosted one`;
}
