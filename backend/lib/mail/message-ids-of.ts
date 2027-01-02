/** `<id@host>` tokens of an In-Reply-To or References header, as written. */
export const messageIdsOf = (header: string): string[] => header.match(/<[^<>\s]{1,998}>/g) ?? [];
