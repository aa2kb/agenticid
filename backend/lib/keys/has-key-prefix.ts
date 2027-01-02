/** New keys start with this. */
export const KEY_PREFIX = "ia_live_";
/** Keys issued earlier start with this and keep working. */
const OLD_PREFIX = "ia_test_";

/** Whether the text can be one of our keys at all. */
export const hasKeyPrefix = (secret: string): boolean =>
  secret.startsWith(KEY_PREFIX) || secret.startsWith(OLD_PREFIX);
