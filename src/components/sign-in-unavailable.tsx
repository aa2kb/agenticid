import { Link } from "@void/react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** Shown instead of the email form when Clerk cannot load: no code can be sent, so none is promised. */
export function SignInUnavailable() {
  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Sign-in is unavailable</CardTitle>
        <CardDescription>No code can be sent from here right now.</CardDescription>
      </CardHeader>
      <CardContent className="grid">
        <Link href="/demo" className={buttonVariants()}>
          Explore the sample
        </Link>
      </CardContent>
    </Card>
  );
}
