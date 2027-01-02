/** The logical key of a bucket: the two ids joined with an underscore. Internal; never shown. */
export const logicalKey = (teamUuid: string, bucketUuid: string): string =>
  `${teamUuid}_${bucketUuid}`;
