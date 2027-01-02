type Place = { at: number; id: string };

/** Where a page of mail ended: `<time in ms>.<id>` of its last entry. A text of any other shape reads as no cursor. */
export const messageCursor = {
  write: ({ at, id }: Place): string => `${at}.${id}`,
  read(cursor: string | undefined): Place | undefined {
    const [, at, id] = /^(\d{1,15})\.(\w{1,64})$/.exec(cursor ?? "") ?? [];
    return at === undefined || id === undefined ? undefined : { at: Number(at), id };
  },
} as const;
