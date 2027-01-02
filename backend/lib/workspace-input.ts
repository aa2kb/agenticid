import { z } from "zod";

import { nameError } from "@/lib/workspace/name-error";
import { slugError } from "@/lib/workspace/slug-error";

const checked = (text: z.ZodString, error: (value: string) => string | null): z.ZodString =>
  text.superRefine((value, ctx) => {
    const message = error(value);
    if (message) ctx.addIssue({ code: "custom", message });
  });

/** Body of POST /api/workspaces. */
export const workspaceInput = z.object({
  name: checked(z.string().trim(), nameError),
  slug: checked(z.string().trim().toLowerCase(), slugError),
});

export type WorkspaceInput = z.infer<typeof workspaceInput>;
