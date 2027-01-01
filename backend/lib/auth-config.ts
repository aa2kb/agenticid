import { env } from "void/env";

import { APP_URL } from "@/lib/brand";

import type { ClerkKeys } from "./clerk";

/** Clerk keys for this Worker. Production only accepts session tokens minted for APP_URL (azp claim). */
export function clerkKeys(): ClerkKeys {
  const secretKey = env.CLERK_SECRET_KEY;
  // env.ts marks it optional (Void dev workaround), so a Worker without the secret fails here, loudly.
  if (!secretKey) {
    throw new Error(
      "CLERK_SECRET_KEY is not set (Worker secret: pnpm exec void secret put CLERK_SECRET_KEY)",
    );
  }
  return {
    secretKey,
    publishableKey: env.VITE_CLERK_PUBLISHABLE_KEY,
    jwtKey: env.CLERK_JWT_KEY || undefined,
    authorizedParties: import.meta.env.PROD ? [APP_URL] : undefined,
  };
}
