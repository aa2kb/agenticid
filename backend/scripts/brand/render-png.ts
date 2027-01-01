import sharp from "sharp";

/** Turns a drawing into a PNG of the given width on a white ground. */
export async function renderPng(drawing: string, width: number): Promise<Uint8Array> {
  const picture = sharp(new TextEncoder().encode(drawing), { density: 144 });
  return picture.resize(width).flatten({ background: "white" }).png().toBuffer();
}
