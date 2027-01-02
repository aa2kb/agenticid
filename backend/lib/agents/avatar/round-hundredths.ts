const HUNDREDTHS = 100;

/** A number with at most two decimals, which is as fine as a picture needs. */
export const roundHundredths = (value: number): number =>
  Math.round(value * HUNDREDTHS) / HUNDREDTHS;
