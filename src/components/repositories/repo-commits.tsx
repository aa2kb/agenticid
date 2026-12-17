import { useState } from "react";
import { useLoad } from "@/components/drive/use-load";
import { Failure, Loading, Problem } from "@/components/databases/states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { type ApiCommit, type ApiRepo, errorText, repoApi } from "@/lib/repos/api";
import { shortDate } from "@/lib/teams/view";
import { FileIcon } from "@/components/icons";
import { BranchSelect } from "./repo-files";

const CHANGE = { added: "Added", modified: "Modified", deleted: "Deleted" } as const;

/** What one commit changed, read only. */
function CommitDialog({ repo, commit, onClose }: { repo: ApiRepo; commit: ApiCommit; onClose: () => void }) {
  const [detail, reload] = useLoad(commit.sha, (signal) => repoApi.commit(repo.id, commit.sha, signal));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="break-words">{commit.message.split("\n")[0]}</DialogTitle>
          <DialogDescription>
            {commit.sha.slice(0, 7)} · {commit.author.name}
          </DialogDescription>
        </DialogHeader>
        {detail.status === "loading" && <Loading label="Loading the changes" />}
        {detail.status === "error" && <Problem title="Couldn't load the changes" message={detail.message} retry={reload} />}
        {detail.status === "ready" && (
          <div className="grid max-h-96 min-w-0 gap-2 overflow-y-auto">
            <ItemGroup>
              {detail.data.changes.map((change) => (
                <Item key={change.path} variant="outline" size="sm">
                  <ItemMedia variant="icon">
                    <FileIcon />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle className="break-all">{change.path}</ItemTitle>
                    <ItemDescription>{CHANGE[change.change]}</ItemDescription>
                  </ItemContent>
                </Item>
              ))}
            </ItemGroup>
            {detail.data.changes.length === 0 && <p className="text-sm text-muted-foreground">No files changed.</p>}
            {detail.data.changesTruncated && <p className="text-xs text-muted-foreground">Showing the first 300 files. Clone the repository to see the rest.</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** A branch's history, newest first, a page at a time. */
function History({ repo, branch }: { repo: ApiRepo; branch: string | null }) {
  const [first, reload] = useLoad(branch ?? "", (signal) => repoApi.commits(repo.id, { ref: branch ?? undefined }, signal));
  const [more, setMore] = useState<{ commits: ApiCommit[]; next: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<ApiCommit | null>(null);

  if (first.status === "loading") return <Loading label="Loading the commits" />;
  if (first.status === "error") return <Problem title="Couldn't load the commits" message={first.message} retry={reload} />;
  const commits = [...first.data.commits, ...(more?.commits ?? [])];
  const next = more ? more.next : first.data.next;

  const loadMore = async () => {
    if (next === null) return;
    setBusy(true);
    setError(null);
    try {
      const page = await repoApi.commits(repo.id, { ref: branch ?? undefined, offset: next });
      setMore({ commits: [...(more?.commits ?? []), ...page.commits], next: page.next });
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  if (commits.length === 0) return <p className="text-sm text-muted-foreground">No commits yet.</p>;
  return (
    <div className="grid min-w-0 gap-3">
      <p className="text-sm text-muted-foreground">
        {commits.length}
        {next === null ? "" : "+"} {commits.length === 1 ? "commit" : "commits"}
      </p>
      <ItemGroup>
        {commits.map((commit) => (
          <Item key={commit.sha} variant="outline">
            <ItemContent>
              <ItemTitle>{commit.message.split("\n")[0]}</ItemTitle>
              <ItemDescription>
                {commit.author.name} · {shortDate(new Date(commit.authoredAt).toISOString())} · <span className="font-mono">{commit.sha.slice(0, 7)}</span>
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button variant="ghost" size="sm" aria-label={`View changes in ${commit.sha.slice(0, 7)}`} onClick={() => setOpen(commit)}>
                View changes
              </Button>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
      {open && <CommitDialog repo={repo} commit={open} onClose={() => setOpen(null)} />}
      <Failure message={error} />
      {next !== null && (
        <Button variant="outline" className="justify-self-start" disabled={busy} aria-busy={busy} onClick={() => void loadMore()}>
          {busy ? "Loading…" : "Load more"}
        </Button>
      )}
    </div>
  );
}

export function RepoCommits({ repo, branch, onBranch }: { repo: ApiRepo; branch: string | null; onBranch: (branch: string) => void }) {
  return (
    <div className="grid min-w-0 gap-3">
      <div>
        <BranchSelect repo={repo} value={branch} onChange={onBranch} />
      </div>
      <History key={branch ?? ""} repo={repo} branch={branch} />
    </div>
  );
}
