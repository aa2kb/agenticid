import { bytesUuid } from "./bytes-uuid";
import { unbase32 } from "./unbase32";

/** The two UUIDs a physical bucket name was made from. Throws when it is not a Drive bucket name. */
export function idsFromPhysicalName(name: string): { teamUuid: string; bucketUuid: string } {
  const [team, bucket, ...rest] = name.split("-");
  if (!team || !bucket || rest.length > 0) throw new Error("Not a Drive bucket name");
  return { teamUuid: bytesUuid(unbase32(team)), bucketUuid: bytesUuid(unbase32(bucket)) };
}
