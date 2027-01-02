import { expect, it } from "vitest";

import { apiDocument } from "@/server/api/api-document";

import { openApiDocument } from "./document.ts";
import { writeOperations } from "./write-operations.ts";

it("keeps the types of the API operations up to date with the API", async () => {
  const text = writeOperations(openApiDocument.parse(apiDocument()));

  await expect(text).toMatchFileSnapshot("../../lib/shared/api/operations.ts");
});
