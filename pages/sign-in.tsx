import { Link } from "@void/react";
import { useEffect } from "react";
import { SignInSteps } from "@/components/sign-in-steps";
import { SignInUnavailable } from "@/components/sign-in-unavailable";
import { buttonVariants } from "@/components/ui/button";
import { useEmailSignIn } from "@/hooks/use-email-sign-in";
import { PRODUCT_NAME, SITE_URL } from "@/lib/brand";
import { loadPage } from "@/lib/navigate";
import { AppTheme } from "@/components/console/app-theme";
import type { Props } from "./sign-in.server";

/** Centred login, default shadcn only: the product link, two lines of copy, then the email-code steps. */
function SignIn({ email, redirectTo }: Props) {
  const flow = useEmailSignIn(email);
  const unavailable = flow.status === "unavailable";

  // A full page load, so the server reads the new session cookie.
  useEffect(() => {
    if (flow.step === "done") loadPage(redirectTo, { replace: true });
  }, [flow.step, redirectTo]);

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6">
      <Link href={SITE_URL} reloadDocument className={buttonVariants({ variant: "link", size: "sm" })}>
        {PRODUCT_NAME}
      </Link>
      <div className="flex max-w-sm flex-col gap-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Welcome to {PRODUCT_NAME}</h1>
        <p className="text-muted-foreground">{unavailable ? "Explore the sample console instead." : "Sign in with your email."}</p>
      </div>
      {unavailable ? <SignInUnavailable /> : <SignInSteps flow={flow} />}
    </main>
  );
}

/** In the Agentframe app theme, like the console it leads to. */
export default function SignInPage(props: Props) {
  return (
    <AppTheme>
      <SignIn {...props} />
    </AppTheme>
  );
}
