import { expect, it } from "vitest";

import { isCustomerInstance } from "@/server/databases/customer-instance";
import { physicalD1Name } from "@/server/databases/physical-name";

const OURS = "0b5f5e0e-1d5e-4a7e-9d0a-2f6a9d7d6f11";
const OTHER = "9c1f6d7e-3a4b-4c8d-8e9f-0a1b2c3d4e5f";
const mapping = { instanceUuid: OURS, physicalName: physicalD1Name(OURS) };

it("requires the provisioned name for the same instance", () => {
  expect(isCustomerInstance(mapping)).toBe(true);
  expect(isCustomerInstance({ ...mapping, physicalName: physicalD1Name(OTHER) })).toBe(false);
  expect(isCustomerInstance({ ...mapping, physicalName: "unrelated" })).toBe(false);
  expect(isCustomerInstance({ ...mapping, instanceUuid: "" })).toBe(false);
});
