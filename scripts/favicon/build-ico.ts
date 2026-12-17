/** Packs square PNG images into one .ico file (PNG-compressed entries, Vista+ format). */
export function buildIco(images: { size: number; png: Uint8Array }[]): Uint8Array {
  const headerSize = 6;
  const entrySize = 16;
  let offset = headerSize + entrySize * images.length;
  const total = offset + images.reduce((sum, img) => sum + img.png.length, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type: icon
  view.setUint16(4, images.length, true);
  images.forEach((img, i) => {
    const e = headerSize + i * entrySize;
    out[e] = img.size >= 256 ? 0 : img.size; // width (0 = 256)
    out[e + 1] = img.size >= 256 ? 0 : img.size; // height
    view.setUint16(e + 4, 1, true); // colour planes
    view.setUint16(e + 6, 32, true); // bits per pixel
    view.setUint32(e + 8, img.png.length, true);
    view.setUint32(e + 12, offset, true);
    out.set(img.png, offset);
    offset += img.png.length;
  });
  return out;
}
