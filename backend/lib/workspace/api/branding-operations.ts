import { body } from "../../api/body";
import { json } from "../../api/json";
import type { Operation } from "../../api/mounted-route";
import { brandingAnswer, brandingChange } from "./branding-schemas";

const tags = ["Workspace"];

export const READ_BRANDING = {
  method: "get",
  path: "/workspace/branding",
  tags,
  summary: "Read workspace branding",
  responses: { 200: json(brandingAnswer, "Header and colours") },
} as const satisfies Operation;

export const CHANGE_BRANDING = {
  method: "patch",
  path: "/workspace/branding",
  tags,
  summary: "Customize the public header, colours and logo (Admin)",
  request: { body: body(brandingChange) },
  responses: { 200: json(brandingAnswer, "Updated branding") },
} as const satisfies Operation;
