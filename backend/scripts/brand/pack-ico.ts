/** One picture of an icon file, with its width, which is also its height. */
export type IcoPicture = {
  readonly size: number;
  readonly png: Uint8Array;
};

const HEADER_BYTES = 6;
const ENTRY_BYTES = 16;
const LITTLE_ENDIAN = true;

function describeFile(count: number): Uint8Array {
  const view = new DataView(new ArrayBuffer(HEADER_BYTES));
  view.setUint16(2, 1, LITTLE_ENDIAN);
  view.setUint16(4, count, LITTLE_ENDIAN);
  return new Uint8Array(view.buffer);
}

function describePicture({ size, png }: IcoPicture, start: number): Uint8Array {
  const view = new DataView(new ArrayBuffer(ENTRY_BYTES));
  view.setUint8(0, size);
  view.setUint8(1, size);
  view.setUint16(4, 1, LITTLE_ENDIAN);
  view.setUint16(6, 32, LITTLE_ENDIAN);
  view.setUint32(8, png.length, LITTLE_ENDIAN);
  view.setUint32(12, start, LITTLE_ENDIAN);
  return new Uint8Array(view.buffer);
}

/** Packs PNG pictures into one ICO file: a header, one entry for each picture, then the pictures in the same order. */
export function packIco(pictures: readonly IcoPicture[]): Uint8Array {
  const start = HEADER_BYTES + pictures.length * ENTRY_BYTES;
  const entries = pictures.map((picture, index) => {
    const before = pictures.slice(0, index).reduce((total, { png }) => total + png.length, 0);
    return describePicture(picture, start + before);
  });
  const parts = [describeFile(pictures.length), ...entries, ...pictures.map(({ png }) => png)];
  return Uint8Array.from(parts.flatMap((part) => [...part]));
}
