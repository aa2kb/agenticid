/** Body of POST /api/agents, checked with the same rules as the form. */
import { z } from "zod";

import { agentSlugError } from "@/lib/agent/agent-slug-error";
import { firstNameError } from "@/lib/agent/first-name-error";
import { lastNameError } from "@/lib/agent/last-name-error";

import { avatarInput } from "../api/schemas";

/** Teams one request may name; the API takes as many. */
const TEAM_LIMIT = 20;

export const consoleAgentInput = z
  .strictObject({
    firstName: z.string(),
    lastName: z.string().default(""),
    slug: z.string().trim().toLowerCase(),
    teamIds: z.array(z.string().min(1)).max(TEAM_LIMIT).default([]),
    avatar: avatarInput.optional(),
    canCreateTeams: z.boolean().default(true),
  })
  .superRefine(({ firstName, lastName, slug }, ctx) => {
    const message =
      firstNameError(firstName) ?? lastNameError(firstName, lastName) ?? agentSlugError(slug);
    if (message) ctx.addIssue({ code: "custom", message });
  });
