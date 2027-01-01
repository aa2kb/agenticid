import { z } from "zod";

import { errorBody } from "@/server/api/schemas";
import {
  candidateTeam,
  driveSchema,
  grantSchema,
  listingSchema,
  nodeSchema,
} from "@/server/drive/schemas";
import { sharingSchema } from "@/server/workspace/sharing";

const listedDrive = driveSchema.extend({ sharing: sharingSchema });
const index = z.object({ drives: z.tuple([listedDrive]).rest(listedDrive) });
const roster = z.object({
  owner: z.strictObject({ id: z.string(), name: z.string() }),
  grants: z.array(grantSchema),
});
const candidates = z.object({
  agents: z.array(z.object({ id: z.string(), name: z.string(), slug: z.string() })),
  teams: z.array(candidateTeam.strict()),
});

/** Validate each requested response shape, retaining the original body for disclosure tests. */
export class DriveReply {
  readonly status: number;
  readonly headers: Headers;
  readonly data: unknown;

  private constructor(response: Response, data: unknown) {
    this.status = response.status;
    this.headers = response.headers;
    this.data = data;
  }

  static async read(response: Response): Promise<DriveReply> {
    const format = response.headers.get("content-type") ?? "";
    const data: unknown = format.includes("json")
      ? await response.json()
      : new Uint8Array(await response.arrayBuffer());
    return new DriveReply(response, data);
  }

  get drives(): z.infer<typeof index>["drives"] {
    return index.parse(this.data).drives;
  }

  get drive(): z.infer<typeof driveSchema> {
    return z.object({ drive: driveSchema }).parse(this.data).drive;
  }

  get listing(): z.infer<typeof listingSchema> {
    return listingSchema.parse(this.data);
  }

  get node(): z.infer<typeof nodeSchema> {
    return z.object({ node: nodeSchema }).parse(this.data).node;
  }

  get grant(): z.infer<typeof grantSchema> {
    return z.object({ grant: grantSchema }).parse(this.data).grant;
  }

  get roster(): z.infer<typeof roster> {
    return roster.parse(this.data);
  }

  get candidates(): z.infer<typeof candidates> {
    return candidates.parse(this.data);
  }

  get error(): z.infer<typeof errorBody>["error"] {
    return errorBody.parse(this.data).error;
  }

  get bytes(): Uint8Array {
    return z.instanceof(Uint8Array).parse(this.data);
  }
}
