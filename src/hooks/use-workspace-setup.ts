import { fetch, FetchError } from "void/client";
import { useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { APP_PATH } from "@/lib/brand";
import type { WorkspaceSetup } from "@/lib/console/types";
import { loadPage } from "@/lib/navigate";
import { nameError, slugError, slugFromName } from "@/lib/workspace/rules";
import type { ApiError } from "@/server/errors";

/** `field` says which input the message belongs to; without one it belongs to the whole card. */
export type SetupError = { field?: "name" | "slug"; message: string };

const NOT_OPENED = "The team did not open. Try again.";
const NOT_CHECKED: WorkspaceSetup = { open: [], canCreate: false, unchecked: true };

const apiErrorOf = (error: unknown) => (error instanceof FetchError ? (error.data as ApiError | undefined)?.error : undefined);

/** Makes the workspace's organization active, then loads the console again so the server sees it. */
async function enter(orgId: string): Promise<void> {
  await authClient.openOrganization(orgId);
  loadPage(APP_PATH);
}

/** The current choices, or "unchecked" when they cannot be read. */
async function currentSetup(): Promise<WorkspaceSetup> {
  try {
    return ((await fetch("/api/workspaces")) as { setup: WorkspaceSetup }).setup;
  } catch {
    return NOT_CHECKED;
  }
}

/** The create-workspace form and the "open" buttons. The address follows the name until it is edited. */
export function useWorkspaceSetup(initial: WorkspaceSetup) {
  const [setup, setSetup] = useState(initial);
  const [name, setName] = useState("");
  const [typedSlug, setTypedSlug] = useState<string | null>(null);
  /** "create", "check" or the organization being opened. */
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<SetupError | null>(null);
  /** A workspace that was created here but did not open. */
  const [created, setCreated] = useState<{ orgId: string; name: string } | null>(null);
  const running = useRef(false);
  const slug = typedSlug ?? slugFromName(name);

  /** One action at a time. `action` returns true when the page is about to be replaced: stay pending then. */
  async function run(key: string, action: () => Promise<boolean>) {
    if (running.current) return;
    running.current = true;
    setPending(key);
    setError(null);
    if (await action()) return;
    running.current = false;
    setPending(null);
  }

  const open = (orgId: string) =>
    run(orgId, async () => {
      try {
        await enter(orgId);
        return true;
      } catch {
        setError({ message: NOT_OPENED });
        return false;
      }
    });

  /** The workspace exists now: whatever goes wrong, offer to open it and never to create it again. */
  async function enterCreated(orgId: string, workspaceName: string): Promise<boolean> {
    try {
      await enter(orgId);
      return true;
    } catch {
      setCreated({ orgId, name: workspaceName });
      const checked = await currentSetup();
      setSetup(checked.open.length ? checked : { open: [{ orgId, name: workspaceName }], canCreate: false });
      setError({ message: "Your team was created, but it did not open. Try again." });
      return false;
    }
  }

  async function createFailed(failure: unknown): Promise<boolean> {
    const { code, message } = apiErrorOf(failure) ?? {};
    if (message && code === "slug_taken") setError({ field: "slug", message });
    else if (message && code === "invalid_input") setError({ message });
    else {
      // Denied, or no clear answer: look at the memberships before another attempt is offered.
      setSetup(await currentSetup());
      setError({ message: message ?? "Could not create the team. Try again." });
    }
    return false;
  }

  const create = () => {
    const invalidName = nameError(name);
    const invalidSlug = slugError(slug);
    if (invalidName) return setError({ field: "name", message: invalidName });
    if (invalidSlug) return setError({ field: "slug", message: invalidSlug });
    return run("create", async () => {
      let workspace: { orgId: string; name: string };
      try {
        ({ workspace } = (await fetch("/api/workspaces", { method: "POST", body: { name, slug } })) as { workspace: typeof workspace });
      } catch (failure) {
        return createFailed(failure);
      }
      return enterCreated(workspace.orgId, workspace.name);
    });
  };

  const check = () =>
    run("check", async () => {
      setSetup(await currentSetup());
      return false;
    });

  return { setup, name, setName, slug, setSlug: setTypedSlug, pending, error, created, create, open, check };
}
