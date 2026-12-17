import { Link } from "@void/react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAccessRequest } from "@/hooks/use-access-request";
import { PRODUCT_NAME, SIGN_IN_PATH, SITE_URL } from "@/lib/brand";
import { AppTheme } from "@/components/console/app-theme";
import type { Props } from "./request-access.server";

/** Waiting list: new teams are let in by hand for now, so visitors leave their email here (docs/access-requests.md). */
function RequestAccess({ email }: Props) {
  const form = useAccessRequest(email);
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6">
      <Link href={SITE_URL} reloadDocument className={buttonVariants({ variant: "link", size: "sm" })}>
        {PRODUCT_NAME}
      </Link>
      <div className="flex max-w-sm flex-col gap-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">Request access</h1>
        <p className="text-muted-foreground">New teams join by invitation for now. Leave your email and we will write to you when there is room.</p>
      </div>
      {form.sentTo ? (
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>You are on the list</CardTitle>
            <CardDescription>We will write to {form.sentTo} when your team can start.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2">
            <Link href="/demo" className={buttonVariants()}>
              Explore the sample
            </Link>
            <Link href={SIGN_IN_PATH} className={buttonVariants({ variant: "ghost" })}>
              Already have an account? Log in
            </Link>
          </CardContent>
        </Card>
      ) : (
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>Join the waiting list</CardTitle>
            <CardDescription>Only the email is needed. The rest helps us plan.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4" onSubmit={form.submit} noValidate>
              <div className="grid gap-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="email" value={form.email} onChange={(e) => form.setEmail(e.target.value)} required />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="name">Name (optional)</Label>
                <Input id="name" autoComplete="name" maxLength={form.limits.name} value={form.name} onChange={(e) => form.setName(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="company">Company (optional)</Label>
                <Input id="company" autoComplete="organization" maxLength={form.limits.company} value={form.company} onChange={(e) => form.setCompany(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="note">What will your agents do? (optional)</Label>
                <Textarea id="note" maxLength={form.limits.note} value={form.note} onChange={(e) => form.setNote(e.target.value)} />
              </div>
              {form.error && (
                <p role="alert" className="text-sm text-destructive">
                  {form.error}
                </p>
              )}
              <Button type="submit" disabled={form.pending} focusableWhenDisabled={form.pending}>
                {form.pending ? "Sending…" : "Request access"}
              </Button>
              <Link href={SIGN_IN_PATH} className={buttonVariants({ variant: "ghost" })}>
                Already have an account? Log in
              </Link>
            </form>
          </CardContent>
        </Card>
      )}
    </main>
  );
}

/** In the Agentframe app theme, like the console it leads to. */
export default function RequestAccessPage(props: Props) {
  return (
    <AppTheme>
      <RequestAccess {...props} />
    </AppTheme>
  );
}
