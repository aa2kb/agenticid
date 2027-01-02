import { expect, it } from "vitest";

import { idsFromPhysicalName } from "./ids-from-physical-name";
import { unbase32 } from "./unbase32";
import { uuidBytes } from "./uuid-bytes";

it("refuses a name that is not two parts", () => {
  for (const name of ["", "abc", "abc-", "-abc", "a-b-c"]) {
    expect(() => idsFromPhysicalName(name)).toThrow("Not a Drive bucket name");
  }
});

it("refuses text that is not Base32 or a lower-case UUID", () => {
  expect(() => unbase32("ABC")).toThrow("Not a Base32 string");
  expect(() => uuidBytes("0B1C2D3E-4F50-4162-8374-95A6B7C8D9E0")).toThrow("Not a lower-case UUID");
});
