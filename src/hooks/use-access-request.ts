import { fetch, FetchError } from "void/client";
import { useState, type FormEvent } from "react";
import { ACCESS_LIMITS, accessRequestInput } from "@/lib/access-request";
import type { ApiError } from "@/server/errors";

/** The request-access form (docs/access-requests.md): checks the fields, sends them, and remembers that it worked. */
export function useAccessRequest(initialEmail = "") {
  const [email, setEmail] = useState(initialEmail);
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (pending) return;
    const parsed = accessRequestInput.safeParse({ email, name, company, note });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the form");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await fetch("/api/access-requests", { method: "POST", body: parsed.data });
      setSentTo(parsed.data.email);
    } catch (failure) {
      const message = failure instanceof FetchError ? (failure.data as ApiError | undefined)?.error.message : undefined;
      setError(message ?? "Could not send the request. Try again.");
    } finally {
      setPending(false);
    }
  }

  return { email, setEmail, name, setName, company, setCompany, note, setNote, pending, error, sentTo, submit, limits: ACCESS_LIMITS };
}
