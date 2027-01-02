/** Row ids: a short prefix plus a random UUID without dashes. */
export const newId = (prefix: string): string =>
  `${prefix}_${crypto.randomUUID().replaceAll("-", "")}`;
