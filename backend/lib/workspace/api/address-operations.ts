import { body } from "../../api/body";
import { json } from "../../api/json";
import type { Operation } from "../../api/mounted-route";
import {
  addressAnswer,
  addressChange,
  availabilityAnswer,
  availabilityQuery,
  cooldownAnswer,
} from "./address-schemas";

const tags = ["Workspace"];

export const CHECK_ADDRESS = {
  method: "get",
  path: "/workspace/availability",
  tags,
  summary: "Check a workspace mail suffix",
  request: { query: availabilityQuery },
  responses: { 200: json(availabilityAnswer, "Availability and reason") },
} as const satisfies Operation;

export const READ_ADDRESS = {
  method: "get",
  path: "/workspace/address",
  tags,
  summary: "Read the address and change deadline",
  responses: { 200: json(addressAnswer, "Current address and server time") },
} as const satisfies Operation;

export const CHANGE_ADDRESS = {
  method: "patch",
  path: "/workspace/address",
  tags,
  summary: "Confirm an address change (Admin)",
  description:
    "Changes all agent mailboxes together. The old addresses stop working and remain reserved. Once every 24 hours.",
  request: { body: body(addressChange) },
  responses: {
    200: json(addressAnswer, "New address"),
    429: {
      ...json(cooldownAnswer, "Next allowed time"),
      headers: { "Retry-After": { schema: { type: "integer" } } },
    },
  },
} as const satisfies Operation;
