/** A message id as mail headers write it: `<id@host>`. */
export const bracketed = (id: string): string => (id.startsWith("<") ? id : `<${id}>`);
