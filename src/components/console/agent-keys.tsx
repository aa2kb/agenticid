import { fetch, FetchError } from "void/client";
import { useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import type { AgentKey } from "@/lib/console/types";
import { KeyLeftIcon as KeyIcon } from "@/components/icons";
import { PlusIcon } from "@/components/icons";
import { DeleteDustbin01Icon as TrashIcon } from "@/components/icons";
import type { ApiError } from "@/server/errors";
import { CopyButton } from "./copy-button";

const messageOf = (error: unknown) => (error instanceof FetchError ? (error.data as ApiError | undefined)?.error.message : undefined) ?? "Something went wrong. Try again.";
const day = (iso: string) => iso.slice(0, 10);

function KeyRow({ apiKey, last, onRevoke }: { apiKey: AgentKey; last: boolean; onRevoke: (key: AgentKey) => void }) {
  const revoked = apiKey.revokedAt !== null;
  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <KeyIcon className="size-4 shrink-0" aria-hidden="true" />
            <code className="font-mono text-sm">{apiKey.prefix}…</code>
            <Badge variant={revoked ? "destructive-light" : "success-light"}>{revoked ? "Revoked" : "Active"}</Badge>
          </div>
          <div className="text-muted-foreground text-xs">
            Created {day(apiKey.createdAt)}
            {revoked ? ` · Revoked ${day(apiKey.revokedAt as string)}` : ` · ${apiKey.lastUsedAt ? `Last used ${day(apiKey.lastUsedAt)}` : "Never used"}`}
          </div>
        </div>
        {!revoked && (
          <Button type="button" variant="destructive" size="sm" onClick={() => onRevoke(apiKey)}>
            <TrashIcon data-icon="inline-start" aria-hidden="true" />
            Revoke
          </Button>
        )}
      </div>
      {!last && <Separator />}
    </div>
  );
}

/** The keys of one agent, for team admins: issue (shown once) and revoke. Composed from ReUI Form 8 (API keys). */
export function AgentKeys({ slug, initial }: { slug: string; initial: AgentKey[] }) {
  const [keys, setKeys] = useState(initial);
  const [fresh, setFresh] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<AgentKey | null>(null);
  const [pending, setPending] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The server's first HTML has no click handlers yet: a click before the page is interactive would be lost without a word.
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const running = useRef(false);

  async function guarded(run: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setPending(true);
    setError(null);
    try {
      await run();
    } catch (failure) {
      const message = messageOf(failure);
      setError(message);
      toast.error(message);
    } finally {
      running.current = false;
      setPending(false);
    }
  }

  const create = () =>
    guarded(async () => {
      setCreating(true);
      try {
        const { key, apiKey } = (await fetch("/api/agents/[slug]/keys", { method: "POST", params: { slug }, body: {} })) as { key: string; apiKey: AgentKey };
        setFresh(key);
        setKeys((current) => [apiKey, ...current]);
      } finally {
        setCreating(false);
      }
      // The list shown is the server's: reload it, so what is on screen is what exists.
      try {
        const { apiKeys } = (await fetch("/api/agents/[slug]/keys", { method: "GET", params: { slug } })) as { apiKeys: AgentKey[] };
        setKeys(apiKeys);
      } catch {
        // The key above was created and is shown; a failed reload changes nothing about that.
      }
    });

  const revoke = () =>
    guarded(async () => {
      if (!revoking) return;
      const { apiKey } = (await fetch("/api/agents/[slug]/keys/[id]", { method: "DELETE", params: { slug, id: revoking.id }, body: {} })) as { apiKey: AgentKey };
      setKeys((current) => current.map((k) => (k.id === apiKey.id ? apiKey : k)));
      setRevoking(null);
      toast.success("Key revoked");
    });

  return (
    <Frame stacked className="w-full">
      <FrameHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-0.5">
          <FrameTitle>
            <h2>API keys</h2>
          </FrameTitle>
          <FrameDescription>Let this agent read and send its own mail through the API, MCP or CLI.</FrameDescription>
        </div>
        <Button type="button" size="sm" onClick={() => void create()} disabled={pending || !ready} focusableWhenDisabled={pending || !ready} aria-busy={creating}>
          <PlusIcon data-icon="inline-start" aria-hidden="true" />
          {creating ? "Creating…" : "Create key"}
        </Button>
      </FrameHeader>
      {error && (
        <FramePanel>
          <Alert variant="destructive" role="alert">
            <AlertTitle>{error}</AlertTitle>
          </Alert>
        </FramePanel>
      )}
      {fresh && (
        <FramePanel>
          <Alert variant="success">
            <KeyIcon aria-hidden="true" />
            <AlertTitle>Copy this key now. It is shown only once.</AlertTitle>
            <AlertAction>
              <Button type="button" variant="outline" size="sm" onClick={() => setFresh(null)}>
                Done
              </Button>
            </AlertAction>
            <AlertDescription>
              <span className="flex min-w-0 items-center gap-1">
                <code className="min-w-0 break-all font-mono text-xs">{fresh}</code>
                <CopyButton value={fresh} label="Copy key" />
              </span>
            </AlertDescription>
          </Alert>
        </FramePanel>
      )}
      <FramePanel className="p-0">
        {keys.length ? keys.map((k, i) => <KeyRow key={k.id} apiKey={k} last={i === keys.length - 1} onRevoke={setRevoking} />) : <p className="text-muted-foreground px-4 py-6 text-sm">No keys yet.</p>}
      </FramePanel>
      <Dialog open={revoking !== null} onOpenChange={(open) => !open && !running.current && setRevoking(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Revoke key</DialogTitle>
            <DialogDescription>Anything using {revoking?.prefix}… stops working at once. This cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="px-6 pb-6">
            <DialogClose render={<Button type="button" variant="outline" />}>Keep key</DialogClose>
            <Button type="button" variant="destructive" onClick={() => void revoke()} disabled={pending} focusableWhenDisabled={pending}>
              <TrashIcon data-icon="inline-start" aria-hidden="true" />
              Revoke key
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Frame>
  );
}
