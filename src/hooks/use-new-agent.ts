import { fetch, FetchError } from "void/client";
import { useRef, useState, type FormEvent } from "react";
import { randomAvatar, type Avatar } from "@/lib/agent/avatar";
import { agentSlugError, agentSlugFromName, firstNameError, lastNameError } from "@/lib/agent/rules";
import type { AgentRef } from "@/lib/console/types";
import type { ApiError } from "@/server/errors";

export type AgentField = "first" | "last" | "slug";

/** `field` says which input the message belongs to; without one it belongs to the whole form. */
export type NewAgentError = { field?: AgentField; message: string };

export const fieldId = (field: AgentField) => `new-agent-${field}`;

const apiErrorOf = (error: unknown) => (error instanceof FetchError ? (error.data as ApiError | undefined)?.error : undefined);

const failureOf = (error: unknown): NewAgentError => {
  const { code, message } = apiErrorOf(error) ?? {};
  if (!message) return { message: "Could not add the agent. Try again." };
  return code === "slug_taken" ? { field: "slug", message } : { message };
};

function invalid(first: string, last: string, slug: string): NewAgentError | null {
  const checks: [AgentField, string | null][] = [["first", firstNameError(first)], ["last", lastNameError(first, last)], ["slug", agentSlugError(slug)]];
  const failed = checks.find(([, message]) => message);
  return failed ? { field: failed[0], message: failed[1] as string } : null;
}

/** The new-agent form. The address follows the name until it is edited. */
export function useNewAgent(onCreated: (agent: AgentRef) => Promise<void>, firstTeam: string | null = null) {
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [typedSlug, setSlug] = useState<string | null>(null);
  const [teamIds, setTeamIds] = useState<string[]>(firstTeam ? [firstTeam] : []);
  const [avatar, setAvatar] = useState<Avatar>(() => randomAvatar());
  const [canCreateTeams, setCanCreateTeams] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<NewAgentError | null>(null);
  const running = useRef(false);
  const slug = typedSlug ?? agentSlugFromName(first, last);

  const show = (next: NewAgentError) => {
    setError(next);
    if (next.field) document.getElementById(fieldId(next.field))?.focus();
  };

  async function send() {
    try {
      const body = { firstName: first, lastName: last, slug, teamIds, avatar, canCreateTeams };
      const { agent } = (await fetch("/api/agents", { method: "POST", body })) as { agent: AgentRef };
      await onCreated(agent);
    } catch (failure) {
      show(failureOf(failure));
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (running.current) return;
    const problem = invalid(first, last, slug);
    if (problem) return show(problem);
    running.current = true;
    setPending(true);
    setError(null);
    await send();
    running.current = false;
    setPending(false);
  }

  const reset = () => {
    setFirst("");
    setLast("");
    setSlug(null);
    setTeamIds(firstTeam ? [firstTeam] : []);
    setAvatar(randomAvatar());
    setCanCreateTeams(true);
    setError(null);
  };

  /** A changed answer is no longer the one the message was about. */
  const edit = (set: (value: string) => void) => (value: string) => {
    set(value);
    setError(null);
  };

  return { first, setFirst: edit(setFirst), last, setLast: edit(setLast), slug, setSlug: edit(setSlug), teamIds, setTeamIds, avatar, setAvatar, canCreateTeams, setCanCreateTeams, pending, error, submit, reset, running };
}
