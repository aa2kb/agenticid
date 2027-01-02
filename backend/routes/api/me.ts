import { defineHandler } from "void";

import { requireUser, signedInUser } from "@/server/guards";
import { toPublicUser } from "@/server/public-user";

/** Signed-in user: GET /api/me (session cookie or Authorization: Bearer <Clerk session token>). */
export const GET = defineHandler(requireUser, (c) => ({ user: toPublicUser(signedInUser(c)) }));
