/** A file of a mail as its bytes. */
export type MailFileContent = { filename: string; contentType: string; content: Uint8Array };

/** The same file with its id and its place in the file storage. */
export type StoredMailFile = MailFileContent & { id: string; key: string };
