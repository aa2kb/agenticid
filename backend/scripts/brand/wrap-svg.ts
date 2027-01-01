/** The size of a picture in pixels. */
export type Size = {
  readonly width: number;
  readonly height: number;
};

/** Puts the drawing in an SVG file of the given size. */
export function wrapSvg({ width, height }: Size, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>\n`;
}
