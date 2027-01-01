import { base32, uuidBytes } from "../drive/names";

export const D1_NAME_PREFIX = "agenticid-db-";

/** The name of the D1 database of an instance, fixed by its immutable id. */
export const physicalD1Name = (instanceUuid: string): string =>
  D1_NAME_PREFIX + base32(uuidBytes(instanceUuid));
