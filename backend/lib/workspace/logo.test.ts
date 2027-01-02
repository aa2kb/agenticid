import { describe, expect, it } from "vitest";

import { logoBytes, MAX_LOGO_TEXT } from "./logo";

const dataUrl = (type: string, binary: string): string =>
  `data:image/${type};base64,${btoa(binary)}`;
const PNG = "\u0089PNG\r\n\u001A\n\0\0\0\rIHDR…\0\0\0\0IEND\u00AEB`\u0082".replace("…", "\0");
const WEBP = "RIFF\u000C\0\0\0WEBPVP8 \0\0\0\0";
const refusal: unknown = expect.objectContaining({ status: 400, code: "invalid_logo" });

describe("logoBytes", () => {
  it("reads a PNG, a WebP and a static SVG", () => {
    expect(logoBytes(dataUrl("png", PNG))).toMatchObject({ type: "image/png" });
    expect(logoBytes(dataUrl("webp", WEBP)).bytes).toHaveLength(WEBP.length);
    const svg = logoBytes(dataUrl("svg+xml", "<svg></svg>"));
    expect(new TextDecoder().decode(svg.bytes)).toBe("<svg></svg>");
  });

  it.each([
    ["another type", dataUrl("gif", "GIF89a")],
    ["no data URL", "https://example.com/logo.png"],
    ["an empty image", "data:image/png;base64,"],
    ["broken base64", "data:image/png;base64,abcde"],
    ["a PNG without its end", dataUrl("png", PNG.replace("IEND", "IDAT"))],
    ["a WebP with another length", dataUrl("webp", `${WEBP}more`)],
    ["a PNG that claims to be a WebP", dataUrl("webp", PNG)],
    ["an SVG with a script", dataUrl("svg+xml", "<svg><script/></svg>")],
    ["512 KiB", dataUrl("svg+xml", " ".repeat(524_288))],
    ["a text longer than any small logo", "a".repeat(MAX_LOGO_TEXT + 1)],
  ])("refuses %s", (_name, data) => {
    expect(() => logoBytes(data)).toThrow(refusal);
  });
});
