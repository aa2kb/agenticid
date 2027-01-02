import type { User } from "@schema";

/** Who sent a request and the workspace it is for; all null when signed out. */
export type Session = { user: User | null; orgId: string | null; role: string | null };

/** A session that may not go on, and the answer it gets. */
export type Refusal = { refused: { status: 401 | 403; code: string; message: string } };
