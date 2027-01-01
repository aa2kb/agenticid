/** The file whose page range a key names (section-key.ts), when it names one. */
export const sectionNode = (key: string): string | undefined =>
  /^pdf-text-v1\/(nd_[a-f0-9]{32})\/[1-9]\d{0,3}-[1-9]\d{0,3}\.txt$/.exec(key)?.[1];
