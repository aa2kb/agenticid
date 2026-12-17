import { Link } from "@void/react";
import type { FormEvent, ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CODE_MINUTES, type useEmailSignIn } from "@/hooks/use-email-sign-in";
import { useFocus } from "@/hooks/use-focus";
import { requestAccessPath } from "@/lib/auth-links";
import { NO_ACCOUNT } from "@/lib/clerk-sign-in";

type SignIn = ReturnType<typeof useEmailSignIn>;

/*
 * The sign-in steps, composed from default shadcn components (Card, Input, Label, Button): this is compliant UI
 * (AGENTS.md "UI"). Style it through the theme only. A React Bits Pro auth block may replace a step only if it
 * takes the flow's values and callbacks as props as installed (blocks are never edited). Keep the field labels
 * the tests use.
 */
function Step({ title, description, error, email, onSubmit, children }: { title: string; description: string; error: string | null; email?: string; onSubmit: () => void; children: ReactNode }) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };
  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="grid gap-4" onSubmit={submit}>
          {children}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {error === NO_ACCOUNT && (
            <Link href={requestAccessPath(email ?? "")} className={buttonVariants({ variant: "outline" })}>
              Request access
            </Link>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

function Field({ id, label, ...input }: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...input} />
    </div>
  );
}

/** Renders the current sign-in step: email → 6-digit code → first + last name (first sign-in only). */
export function SignInSteps({ flow }: { flow: SignIn }) {
  const field = { email: "email", code: "code", name: "firstName" }[flow.shownStep];
  // The keyboard starts on each step's first field, and returns to the code after a wrong one.
  useFocus(field, flow.shownStep === "code" ? !flow.busy : flow.shownStep === "name" || flow.status === "ready");
  // While an action runs a button ignores presses but keeps the keyboard.
  const pendingProps = { disabled: flow.busy, focusableWhenDisabled: flow.busy };
  // Each step has its own key, so an input never keeps what was typed in the step before.
  // shownStep keeps the last step on screen while leaving, so nothing flashes.
  if (flow.shownStep === "code") {
    return (
      <Step key="code" title="Check your email" description={`Enter the 6-digit code sent to ${flow.codeSentTo}. It expires in ${CODE_MINUTES} minutes.`} error={flow.error} onSubmit={() => undefined}>
        <Field
          id="code"
          label="Sign-in code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          readOnly={flow.busy}
          onChange={(e) => e.target.value.length === 6 && flow.verify(e.target.value)}
        />
        <Button type="button" variant="ghost" onClick={() => void flow.resend()} {...pendingProps}>
          {flow.pending === "verify" ? "Checking code…" : flow.pending === "resend" ? "Sending…" : "Send a new code"}
        </Button>
        <Button type="button" variant="ghost" onClick={flow.changeEmail} disabled={flow.busy}>
          Use a different email
        </Button>
      </Step>
    );
  }
  if (flow.shownStep === "name") {
    return (
      <Step key="name" title="What's your name?" description="Add your name to finish." error={flow.error} onSubmit={flow.saveName}>
        <Field id="firstName" label="First name" autoComplete="given-name" value={flow.firstName} onChange={(e) => flow.setFirstName(e.target.value)} required />
        <Field id="lastName" label="Last name" autoComplete="family-name" value={flow.lastName} onChange={(e) => flow.setLastName(e.target.value)} required />
        <Button type="submit" {...pendingProps}>
          {flow.pending === "name" ? "Saving…" : "Continue"}
        </Button>
      </Step>
    );
  }
  // The same frame while sign-in loads, but nothing can be typed or sent until a code can really be sent.
  const waiting = flow.status !== "ready";
  return (
    <Step key="email" title="Sign in" description="We'll email you a 6-digit code." error={flow.error} email={flow.email} onSubmit={flow.sendCode}>
      <Field id="email" label="Email" type="email" autoComplete="email" value={flow.email} onChange={(e) => flow.setEmail(e.target.value)} disabled={waiting} required />
      <Button type="submit" disabled={flow.busy || waiting} focusableWhenDisabled={flow.busy}>
        {flow.pending === "send" ? "Sending code…" : "Continue"}
      </Button>
    </Step>
  );
}
