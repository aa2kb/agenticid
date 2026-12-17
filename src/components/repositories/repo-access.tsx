import { type ReactNode, useState } from "react";
import { useLoad } from "@/components/drive/use-load";
import { Failure, Loading, Problem } from "@/components/databases/states";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { type Access, type ApiRepo, errorText, type GitToken, type Identity, repoApi } from "@/lib/repos/api";
import { shortDate } from "@/lib/teams/view";
import { BotIcon as ArtificialIntelligenceIcon } from "@/components/icons";
import { KeyLeftIcon as KeyIcon } from "@/components/icons";
import { UserIcon } from "@/components/icons";
import { UserCircleIcon as UsersIcon } from "@/components/icons";
import { RoleDialog, TokenDialog } from "./repo-dialogs";

const ROLE = { owner: "Owner", write: "Write", read: "Read" } as const;
const ICONS = { user: UserIcon, agent: ArtificialIntelligenceIcon, team: UsersIcon } as const;

function Person({ subject, role, children }: { subject: Identity | Access["subject"]; role: string; children?: ReactNode }) {
  const Icon = ICONS[subject.type];
  return (
    <Item variant="outline">
      <ItemMedia variant="icon">
        <Icon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{subject.name}</ItemTitle>
        <ItemDescription>{role}</ItemDescription>
      </ItemContent>
      {children && <ItemActions>{children}</ItemActions>}
    </Item>
  );
}

/** A confirmation before access or a token is taken away; a refusal stays in the dialog. */
function Confirm({ title, description, confirm, onConfirm, onClose }: { title: string; description: string; confirm: string; onConfirm: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (caught) {
      setError(errorText(caught));
      setBusy(false);
    }
  };
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <Failure message={error} />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={busy} aria-busy={busy} onClick={() => void run()}>
            {confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Grants and grantees. Only the owner reads or changes them; everyone else sees the owner and their own level. */
function People({ repo, onChanged }: { repo: ApiRepo; onChanged: () => void }) {
  const isOwner = repo.role === "owner";
  const [access, reload] = useLoad(isOwner ? `${repo.id}:${repo.updatedAt}:${repo.shared}` : null, (signal) => repoApi.access(repo.id, signal));
  const [editing, setEditing] = useState<Access | null>(null);
  const [removing, setRemoving] = useState<Access | null>(null);
  const changed = () => {
    reload();
    onChanged();
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>People with access</CardTitle>
        <CardDescription>Only the owner manages sharing. Your access is {ROLE[repo.role]}.</CardDescription>
      </CardHeader>
      <CardContent>
        {isOwner && access.status === "loading" && <Loading label="Loading who has access" />}
        {isOwner && access.status === "error" && <Problem title="Couldn't load who has access" message={access.message} retry={reload} />}
        {(!isOwner || access.status === "ready") && (
          <ItemGroup>
            <Person subject={repo.owner} role="Owner" />
            {isOwner &&
              access.status === "ready" &&
              access.data.access.map((grant) => (
                <Person key={grant.id} subject={grant.subject} role={ROLE[grant.role]}>
                  <Button variant="outline" size="sm" aria-label={`Edit access for ${grant.subject.name}`} onClick={() => setEditing(grant)}>
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" aria-label={`Remove access for ${grant.subject.name}`} onClick={() => setRemoving(grant)}>
                    Remove access
                  </Button>
                </Person>
              ))}
          </ItemGroup>
        )}
      </CardContent>
      {editing && (
        <RoleDialog
          name={editing.subject.name}
          role={editing.role}
          onClose={() => setEditing(null)}
          onSave={async (role) => {
            await repoApi.updateAccess(repo.id, editing.id, { role });
            changed();
          }}
        />
      )}
      {removing && (
        <Confirm
          title={`Remove access for ${removing.subject.name}?`}
          description="Git stops working for them at once, unless another grant still covers them. Their tokens that no longer fit are revoked."
          confirm="Remove access"
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await repoApi.removeAccess(repo.id, removing.id);
            changed();
          }}
        />
      )}
    </Card>
  );
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "always" });

function expiry(at: number) {
  const minutes = Math.max(1, Math.round((at - Date.now()) / 60_000));
  if (minutes < 60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  return hours <= 48 ? relative.format(hours, "hour") : relative.format(Math.round(hours / 24), "day");
}

const about = (token: GitToken) =>
  token.status === "active" ? `Expires ${expiry(token.expiresAt)}` : token.status === "revoked" ? "Revoked" : `Expired ${shortDate(new Date(token.expiresAt).toISOString())}`;

/** The caller's own tokens for this repository. Secrets are never listed. */
function Tokens({ repo, identity }: { repo: ApiRepo; identity: string }) {
  const [tokens, reload] = useLoad(`${repo.id}:${repo.role}:${repo.updatedAt}`, (signal) => repoApi.tokens(repo.id, signal));
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<GitToken | null>(null);
  return (
    <Card>
      <CardHeader>
        <CardTitle>My Git tokens</CardTitle>
        <CardDescription>Create a token for your own identity. It can only use the access you have on this repository.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <Button variant="outline" className="justify-self-start" onClick={() => setCreating(true)}>
          <KeyIcon />
          Create Git token
        </Button>
        {tokens.status === "loading" && <Loading label="Loading your tokens" />}
        {tokens.status === "error" && <Problem title="Couldn't load your tokens" message={tokens.message} retry={reload} />}
        {tokens.status === "ready" && tokens.data.length === 0 && <p className="text-sm text-muted-foreground">No tokens yet.</p>}
        {tokens.status === "ready" && tokens.data.length > 0 && (
          <ItemGroup>
            {tokens.data.map((token) => (
              <Item key={token.id} variant="outline">
                <ItemContent>
                  <ItemTitle>
                    {ROLE[token.scope]} token <span className="font-mono text-xs text-muted-foreground">{token.prefix}…</span>
                  </ItemTitle>
                  <ItemDescription>{about(token)}</ItemDescription>
                </ItemContent>
                {token.status === "active" && (
                  <ItemActions>
                    <Button variant="ghost" size="sm" onClick={() => setRevoking(token)}>
                      Revoke
                    </Button>
                  </ItemActions>
                )}
              </Item>
            ))}
          </ItemGroup>
        )}
      </CardContent>
      <TokenDialog repo={repo} identity={identity} open={creating} onOpenChange={setCreating} onCreated={reload} />
      {revoking && (
        <Confirm
          title="Revoke this token?"
          description="Anything using it stops being able to clone, fetch, pull or push at once."
          confirm="Revoke token"
          onClose={() => setRevoking(null)}
          onConfirm={async () => {
            await repoApi.revokeToken(repo.id, revoking.id);
            reload();
          }}
        />
      )}
    </Card>
  );
}

export function RepoAccess({ repo, identity, onChanged }: { repo: ApiRepo; identity: string; onChanged: () => void }) {
  return (
    <div className="grid min-w-0 gap-3">
      <People repo={repo} onChanged={onChanged} />
      <Tokens repo={repo} identity={identity} />
    </div>
  );
}
