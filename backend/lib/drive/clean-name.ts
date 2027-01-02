import { NAME_MAX } from "./limits";

type CleanName = { ok: true; name: string; key: string } | { ok: false; message: string };

const DELETE = "\u007F";

const refused = (message: string): CleanName => ({ ok: false, message });

/** Looks for slashes and control characters: everything before the space, and the delete character. */
function hasForbiddenCharacter(name: string): boolean {
  for (const char of name) {
    if (char < " " || char === DELETE || char === "/" || char === "\\") return true;
  }
  return false;
}

/** A file or folder name, or why it is not allowed. */
export function cleanName(raw: string, max = NAME_MAX): CleanName {
  const name = raw.normalize("NFC").trim();
  if (!name) return refused("Give it a name");
  if (name.length > max) return refused(`Names can have up to ${max} characters`);
  if (hasForbiddenCharacter(name)) {
    return refused("A name cannot contain slashes or control characters");
  }
  if (name === "." || name === "..") return refused("That name is not allowed");
  return { ok: true, name, key: name.toLowerCase() };
}
