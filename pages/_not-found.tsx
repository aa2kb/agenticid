import { Link } from "@void/react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { APP_PATH, PRODUCT_NAME, SIGN_IN_PATH, SITE_URL } from "@/lib/brand";
import { authClient } from "@/lib/auth-client";

/** A friendly 404 (docs/access-requests.md): says what happened and gives four ways forward; a signed-in user gets "Open console" instead of the sign-up and log-in links. */
export default function NotFound() {
  const { data, isPending } = authClient.useSession();
  const signedIn = data !== null;
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6">
      <Link href={SITE_URL} reloadDocument className={buttonVariants({ variant: "link", size: "sm" })}>
        {PRODUCT_NAME}
      </Link>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1>We could not find that page</h1>
          </CardTitle>
          <CardDescription>The address may have changed, or it never existed. Here is where you can go.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2">
          {isPending ? (
            // Until Clerk has said who is here, show only what is right for everyone.
            <Link href="/demo" className={buttonVariants()}>
              Explore the sample
            </Link>
          ) : signedIn ? (
            <>
              <Link href={APP_PATH} reloadDocument className={buttonVariants()}>
                Open console
              </Link>
              <Link href="/demo" className={buttonVariants({ variant: "outline" })}>
                Explore the sample
              </Link>
            </>
          ) : (
            <>
              <Link href="/demo" className={buttonVariants()}>
                Explore the sample
              </Link>
              <Link href="/request-access" className={buttonVariants({ variant: "outline" })}>
                Request access
              </Link>
              <Link href={SIGN_IN_PATH} className={buttonVariants({ variant: "ghost" })}>
                Log in
              </Link>
            </>
          )}
          <Link href={SITE_URL} reloadDocument className={buttonVariants({ variant: "ghost" })}>
            Back to the home page
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
