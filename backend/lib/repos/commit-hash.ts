const SHA = /^[0-9a-f]{40}$/;

/** Whether a text is a full commit id. */
export const isCommitHash = (text: string): boolean => SHA.test(text);
