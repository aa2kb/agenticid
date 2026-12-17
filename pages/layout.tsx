import { ClerkProvider } from "@clerk/react";
import { shadcn } from "@clerk/ui/themes";
import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { SIGN_IN_PATH, SIGN_OUT_PATH } from "@/lib/brand";
import { expectClerk } from "@/lib/clerk";
import { clerkPublishableKey } from "@/lib/env";
import "@/styles.css";

expectClerk();

/**
 * Root layout: Clerk for every page. clerk-js keeps the session cookie fresh, which the server reads in
 * middleware/01.clerk.ts. Our own sign-in page uses Clerk's custom flow (no Clerk UI components).
 * Clerk's stock shadcn theme makes the account window (openUserProfile) follow the app's colours.
 * MotionConfig: every Motion animation (React Bits blocks use Motion) follows the visitor's reduced-motion setting.
 */
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider publishableKey={clerkPublishableKey()} signInUrl={SIGN_IN_PATH} signUpUrl={SIGN_IN_PATH} afterSignOutUrl={SIGN_OUT_PATH} appearance={{ theme: shadcn }}>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </ClerkProvider>
  );
}
