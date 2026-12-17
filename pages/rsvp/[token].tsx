import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { PRODUCT_NAME } from "@/lib/brand";
import { AppTheme } from "@/components/console/app-theme";
import type { Props } from "./[token].server";

type Answer = "accepted" | "tentative" | "declined";
const CHOICES: { response: Answer; label: string }[] = [
  { response: "accepted", label: "Accept" },
  { response: "tentative", label: "Tentative" },
  { response: "declined", label: "Decline" },
];
const NAMED: Record<string, string> = { needs_response: "Not answered yet", accepted: "You accepted", tentative: "You answered tentatively", declined: "You declined" };

/** A guest outside the workspace answers an invitation from the link in the email . No sign-in. */
function Rsvp({ token, event }: Props) {
  const [answer, setAnswer] = useState<string>(event?.response ?? "needs_response");
  const [pending, setPending] = useState<Answer | null>(null);
  const [error, setError] = useState("");

  async function choose(response: Answer) {
    setPending(response);
    setError("");
    try {
      const sent = await fetch(`/api/rsvp/${token}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ response }) });
      if (!sent.ok) throw new Error("not saved");
      setAnswer(response);
    } catch {
      setError("Your answer was not saved. Try again.");
    } finally {
      setPending(null);
    }
  }

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6">
      <span className="text-sm font-medium text-muted-foreground">{PRODUCT_NAME}</span>
      {event ? (
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>{event.title}</CardTitle>
            <CardDescription>Invitation from {event.organizer}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <div>
              <div className="text-muted-foreground">When</div>
              <div>{event.when}</div>
            </div>
            {event.location && (
              <div>
                <div className="text-muted-foreground">Where</div>
                <div className="break-words">{event.location}</div>
              </div>
            )}
            {event.notes && (
              <div>
                <div className="text-muted-foreground">Notes</div>
                <div className="whitespace-pre-wrap break-words">{event.notes}</div>
              </div>
            )}
            <div>
              <Badge variant={answer === "accepted" ? "default" : answer === "declined" ? "destructive" : "outline"}>{NAMED[answer]}</Badge>
            </div>
            {error && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
          </CardContent>
          <CardFooter className="flex flex-wrap gap-2">
            {CHOICES.map((c) => (
              <Button key={c.response} variant={answer === c.response ? "default" : "outline"} disabled={pending !== null} focusableWhenDisabled onClick={() => choose(c.response)}>
                {pending === c.response ? "Saving…" : c.label}
              </Button>
            ))}
          </CardFooter>
        </Card>
      ) : (
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>This invitation is not available</CardTitle>
            <CardDescription>The link is wrong, or the organizer canceled the event or removed you from it.</CardDescription>
          </CardHeader>
        </Card>
      )}
    </main>
  );
}

/** In the Agentframe app theme, like the console it leads to. */
export default function RsvpPage(props: Props) {
  return (
    <AppTheme>
      <Rsvp {...props} />
    </AppTheme>
  );
}
