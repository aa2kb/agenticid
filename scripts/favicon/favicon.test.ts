import { describe, expect, it } from "vitest";
import { buildIco } from "./build-ico.ts";
import { ICON_COLOR, faviconSvg, iconPathData } from "./icon-svg.ts";

describe("faviconSvg", () => {
  it("has a solid white full-bleed background and the brand colour", () => {
    const svg = faviconSvg(32);
    expect(svg).toContain('<rect width="512" height="512" fill="#ffffff"/>');
    expect(svg).toContain(ICON_COLOR);
    expect(svg).toContain('width="32" height="32"');
  });

  it("draws the Pikaicons logo paths from the icon component", () => {
    const source = '<svg><path stroke="currentColor" d="m1 2 3 4" fill="none" /><path d="M5 6h1" /></svg>';
    expect(iconPathData(source)).toEqual(["m1 2 3 4", "M5 6h1"]);
    expect(faviconSvg(32, source)).toContain('<path d="m1 2 3 4"/>');
    expect(() => iconPathData("<svg/>")).toThrow();
  });

  it("uses the logo icon file by default", () => {
    expect(faviconSvg()).toContain("M5 17.65V19");
  });
});

describe("buildIco", () => {
  it("writes a valid ICO directory pointing at each PNG", () => {
    const a = new Uint8Array([1, 2, 3]);
    const b = new Uint8Array([4, 5]);
    const ico = buildIco([
      { size: 16, png: a },
      { size: 256, png: b },
    ]);
    const view = new DataView(ico.buffer);
    expect(view.getUint16(2, true)).toBe(1); // icon type
    expect(view.getUint16(4, true)).toBe(2); // image count
    expect(ico[6]).toBe(16); // first width
    expect(ico[22]).toBe(0); // 256 is stored as 0
    const firstOffset = view.getUint32(6 + 12, true);
    expect(firstOffset).toBe(6 + 32);
    expect([...ico.slice(firstOffset, firstOffset + 3)]).toEqual([1, 2, 3]);
    expect(ico.length).toBe(6 + 32 + 5);
  });
});
