const ID_LENGTH = 24;

/** A new instance id. It is always made here and never comes from a caller. */
export const instanceId = (): string =>
  `ix-${crypto.randomUUID().replaceAll("-", "").slice(0, ID_LENGTH)}`;
