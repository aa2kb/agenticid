import { workspaceBranding as brands } from "@schema";
import { eq } from "void/db";

import { db } from "@/server/database";

import { ApiProblem, notFound } from "../api/problem";

const invalid = (): ApiProblem =>
  new ApiProblem(400, "invalid_logo", "Use a static SVG, PNG or WebP image under 512 KiB");
const limit = 512 * 1024;

// Keep SVG passive even outside a browser image element. No foreign content, links, CSS or external resources.
function staticSvg(bytes: Uint8Array): boolean {
  const source = new TextDecoder()
    .decode(bytes)
    .trim()
    .replace(/^<\?xml[^?]*\?>\s*/i, "");
  if (!/^<svg[\s>]/.test(source) || !/(?:<\/svg>|\/>)$/.test(source)) return false;
  const allowed = new Set(
    "svg g path circle ellipse line rect polygon polyline title desc defs linearGradient radialGradient stop clipPath mask".split(
      " ",
    ),
  );
  const rest = source.replaceAll(
    /<\/?([a-zA-Z]+)((?:\s+[\w:-]+\s*=\s*(?:"[^"<>]*"|'[^'<>]*'))*)\s*\/?>/g,
    (tag, element: string, attrs: string) => {
      if (!allowed.has(element)) return tag;
      if (
        /\s(?:on\w+|style|[\w:-]*href|src|xml:base)\s*=|[&\\]|url\s*\(\s*(?!#[\w.-]+\))/i.test(
          attrs,
        )
      ) {
        return tag;
      }
      return "";
    },
  );
  return !/[<>&]/.test(rest);
}

export function logoBytes(data: string): { type: string; bytes: Uint8Array<ArrayBuffer> } {
  if (data.length > 699_100) throw invalid();
  const match = /^data:(image\/(?:png|webp|svg\+xml));base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
  if (!match) throw invalid();
  const type = match[1]!;
  let binary: string;
  try {
    binary = atob(match[2]!);
  } catch {
    throw invalid();
  }
  if (binary.length === 0 || binary.length >= limit) throw invalid();
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const png =
    binary.startsWith("\u0089PNG\r\n\u001A\n") &&
    binary.slice(12, 16) === "IHDR" &&
    binary.slice(-8, -4) === "IEND";
  const webp =
    binary.startsWith("RIFF") &&
    binary.slice(8, 15) === "WEBPVP8" &&
    new DataView(bytes.buffer).getUint32(4, true) === bytes.length - 8;
  if (!(type === "image/png" ? png : type === "image/webp" ? webp : staticSvg(bytes))) {
    throw invalid();
  }
  return { type, bytes };
}

export async function logoResponse(token: string): Promise<Response> {
  const [row] = await db
    .select({ logo: brands.logo })
    .from(brands)
    .where(eq(brands.logoToken, token))
    .limit(1);
  if (!row?.logo) throw notFound();
  const { type, bytes } = logoBytes(row.logo);
  return new Response(bytes, {
    headers: {
      "content-type": type,
      "content-security-policy": "default-src 'none'; sandbox",
      "x-content-type-options": "nosniff",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  });
}
