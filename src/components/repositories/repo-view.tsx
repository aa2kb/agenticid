import { useState } from "react";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ApiRepo } from "@/lib/repos/api";
import { RepoAccess } from "./repo-access";
import { RepoActivity } from "./repo-activity";
import { RepoCommits } from "./repo-commits";
import { ConnectDialog, ShareDialog } from "./repo-dialogs";
import { RepoFiles } from "./repo-files";

type Tab = "files" | "commits" | "access" | "activity";

/** One repository: its heading, then Files, Commits, Access and Activity. */
export function RepoView({ repo, identity, onChanged }: { repo: ApiRepo; identity: string; onChanged: () => void }) {
  const [tab, setTab] = useState<Tab>("files");
  const [branch, setBranch] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"share" | "connect" | null>(null);
  const close = (open: boolean) => !open && setDialog(null);

  return (
    <div className="mx-auto grid w-full max-w-5xl min-w-0 content-start gap-4 px-4 pb-6 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight break-all">{repo.name}</h1>
            <Badge variant={repo.shared ? "info-light" : "secondary"}>{repo.shared ? "Shared" : "Private"}</Badge>
            {repo.role !== "owner" && <Badge variant="secondary">{repo.role === "write" ? "Write" : "Read"}</Badge>}
          </div>
          {repo.description && <p className="mt-1 text-sm break-words text-muted-foreground">{repo.description}</p>}
        </div>
        <div className="flex gap-2">
          {repo.role === "owner" && (
            <Button variant="outline" onClick={() => setDialog("share")}>
              Share
            </Button>
          )}
          <Button variant="outline" onClick={() => setDialog("connect")}>
            Connect with Git
          </Button>
        </div>
      </div>
      <Tabs value={tab} onValueChange={(next) => setTab(next as Tab)} className="min-w-0">
        <TabsList>
          <TabsTrigger value="files">Files</TabsTrigger>
          <TabsTrigger value="commits">Commits</TabsTrigger>
          <TabsTrigger value="access">Access</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>
        <TabsContent value="files">
          <RepoFiles repo={repo} branch={branch} onBranch={setBranch} onCommits={() => setTab("commits")} onConnect={() => setDialog("connect")} />
        </TabsContent>
        <TabsContent value="commits">
          <RepoCommits repo={repo} branch={branch} onBranch={setBranch} />
        </TabsContent>
        <TabsContent value="access">
          <RepoAccess repo={repo} identity={identity} onChanged={onChanged} />
        </TabsContent>
        <TabsContent value="activity">
          <RepoActivity repo={repo} />
        </TabsContent>
      </Tabs>
      <ShareDialog repo={repo} open={dialog === "share"} onOpenChange={close} onSaved={onChanged} />
      <ConnectDialog repo={repo} open={dialog === "connect"} onOpenChange={close} onViewAccess={() => setTab("access")} />
    </div>
  );
}
