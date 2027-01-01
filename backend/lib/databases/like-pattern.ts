/** A "contains" pattern for LIKE with ESCAPE '\': the text's own % _ and \ are escaped. */
export const likePattern = (text: string): string =>
  `%${text.replaceAll(/[\\%_]/g, (special) => `\\${special}`)}%`;
