/** The position after the last one; 0 when there is none yet. */
export const nextPosition = (placed: readonly { position: number }[]): number =>
  Math.max(-1, ...placed.map(({ position }) => position)) + 1;
