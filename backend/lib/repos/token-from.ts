import { decodeBase64 } from "../decode-base64";

/** The password of Basic authentication (any user name), or a Bearer token. */
export function tokenFrom(authorization: string | null): string | null {
  const [scheme, value] = (authorization ?? "").trim().split(/\s+/, 2);
  if (!scheme || !value) return null;
  if (scheme.toLowerCase() === "bearer") return value;
  if (scheme.toLowerCase() !== "basic") return null;
  const decoded = decodeBase64(value) ?? "";
  const colon = decoded.indexOf(":");
  return colon === -1 ? null : decoded.slice(colon + 1) || null;
}
