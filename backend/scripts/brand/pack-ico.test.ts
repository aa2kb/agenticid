import { describe, expect, it } from "vitest";

import { packIco } from "./pack-ico.ts";

describe("packIco", () => {
  it("lists each picture with its size and where its bytes start", () => {
    const first = Uint8Array.of(1, 2, 3);
    const second = Uint8Array.of(4, 5, 6, 7);
    const ico = packIco([
      { size: 16, png: first },
      { size: 32, png: second },
    ]);
    const view = new DataView(ico.buffer);

    expect([...ico.subarray(0, 6)]).toStrictEqual([0, 0, 1, 0, 2, 0]);
    expect([view.getUint8(6), view.getUint8(22)]).toStrictEqual([16, 32]);
    const start = view.getUint32(34, true);
    expect(start).toBe(38 + first.length);
    expect(ico.subarray(start, start + view.getUint32(30, true))).toStrictEqual(second);
  });
});
