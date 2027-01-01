import { isCommitHash } from "./commit-hash";

export type BranchTip = { name: string; sha: string };

const LENGTH_DIGITS = 4;
const BRANCH_REF = "refs/heads/";

/** The branch on one line, `<sha> <ref>`; the first line carries the server's abilities after a NUL. */
function branchOn(line: string): BranchTip | null {
  const [record = ""] = line.split("\0", 1);
  const [sha = "", ref = ""] = record.trim().split(" ");
  return isCommitHash(sha) && ref.startsWith(BRANCH_REF)
    ? { name: ref.slice(BRANCH_REF.length), sha }
    : null;
}

/** The `refs/heads/*` of a smart-HTTP ref advertisement (pkt-lines: four hex digits of length, then the line). */
export function parseBranches(bytes: Uint8Array): BranchTip[] {
  const text = new TextDecoder();
  const found: BranchTip[] = [];
  let at = 0;
  while (at + LENGTH_DIGITS <= bytes.length) {
    const start = at + LENGTH_DIGITS;
    const length = Number.parseInt(text.decode(bytes.subarray(at, start)), 16);
    if (!Number.isFinite(length)) break;
    // A length below four marks a pause between groups of lines; nothing follows it.
    const end = Math.max(at + length, start);
    const branch = branchOn(text.decode(bytes.subarray(start, end)));
    if (branch) found.push(branch);
    at = end;
  }
  return found;
}
