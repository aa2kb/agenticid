/** Typed request context (c.get / c.set) and the shared page data (useShared()), set by middleware/01.clerk.ts. */
import type { User } from "@schema";

import type { PublicUser } from "./public-user";

declare module "void" {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- Void keeps the request context in an interface, and only an interface can extend it
  interface CloudContextVariables {
    /** The signed-in user's row, or null. (`user` is reserved by Void's built-in auth, which we do not use.) */
    currentUser: User | null;
    /** The active Clerk Organization of the session, or null. */
    orgId: string | null;
    /** The user's role in that organization ("org:admin", …), or null. */
    orgRole: string | null;
    /** The verified email in the session token (lower case), or null. */
    sessionEmail: string | null;
    /** Sent to every page: read it with useShared() from @void/react. */
    shared: { user: PublicUser | null; sidebarOpen?: boolean };
  }
}
