import { base32 } from "./base32";
import { uuidBytes } from "./uuid-bytes";

/**
 * The R2 bucket name for a logical key: each UUID as 26 lower-case Base32 characters, joined with a hyphen (53
 * characters; R2 allows 3 to 63 of a-z, 0-9 and "-", and no underscores). Lossless: both UUIDs can be read back.
 */
export const physicalBucketName = (teamUuid: string, bucketUuid: string): string =>
  `${base32(uuidBytes(teamUuid))}-${base32(uuidBytes(bucketUuid))}`;
