import { useState } from "react";
import ReactMarkdown from "react-markdown";
import { useLoad } from "@/components/drive/use-load";
import { Loading, Problem } from "@/components/databases/states";
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatBytes } from "@/lib/drive/format";
import { type ApiRepo, type FileEntry, repoApi } from "@/lib/repos/api";
import { GitBranchIcon as ArrowMixIcon } from "@/components/icons";
import { FileIcon } from "@/components/icons";
import { FolderIcon } from "@/components/icons";

/** Descendant styles only: the markdown's own elements carry no classes. */
const MARKDOWN =
  "text-sm leading-relaxed break-words [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1 [&_h3]:font-semibold [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:my-2 [&_pre]:overflow-auto [&_pre]:text-xs [&_code]:font-mono [&_code]:text-xs [&_blockquote]:my-2 [&_blockquote]:pl-3 [&_blockquote]:italic";

export function BranchSelect({ repo, value, onChange }: { repo: ApiRepo; value: string | null; onChange: (branch: string) => void }) {
  const [branches] = useLoad(repo.id, (signal) => repoApi.branches(repo.id, signal));
  const names = branches.status === "ready" ? branches.data.map((b) => b.name) : [];
  const current = value ?? repo.defaultBranch;
  const options = (names.includes(current) ? names : [current, ...names]).map((name) => ({ value: name, label: name }));
  return (
    <Select items={options} value={current} onValueChange={(next) => onChange(next as string)}>
      <SelectTrigger aria-label="Branch">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** One file's contents. Markdown is rendered without raw HTML, images or links: nothing in a repository reaches out. */
function FileBody({ repo, branch, path }: { repo: ApiRepo; branch: string | null; path: string }) {
  const [file, reload] = useLoad(`${branch ?? ""}:${path}`, (signal) => repoApi.file(repo.id, { ref: branch ?? undefined, path }, signal));
  if (file.status === "loading") return <Loading label="Loading the file" />;
  if (file.status === "error") return <Problem title="Couldn't open this file" message={file.message} retry={reload} />;
  const { content, encoding, size, truncated } = file.data;
  if (truncated) return <p className="text-sm text-muted-foreground">This file is {formatBytes(size)}, too large to show. Clone the repository to read it.</p>;
  if (content === null || encoding === "base64") return <p className="text-sm text-muted-foreground">This file isn't text. Clone the repository to open it.</p>;
  if (!/\.(md|markdown)$/i.test(path)) return <pre className="overflow-x-auto font-mono text-xs">{content}</pre>;
  return (
    <div className={MARKDOWN}>
      <ReactMarkdown disallowedElements={["img", "a"]} unwrapDisallowed>
        {content}
      </ReactMarkdown>
    </div>
  );
}

type Props = {
  repo: ApiRepo;
  branch: string | null;
  onBranch: (branch: string) => void;
  onCommits: () => void;
  onConnect: () => void;
};

/** The repository's tree at a branch: folders open in place, files open in a dialog, the README follows. */
export function RepoFiles({ repo, branch, onBranch, onCommits, onConnect }: Props) {
  const [path, setPath] = useState("");
  const [open, setOpen] = useState<FileEntry | null>(null);
  const [listing, reload] = useLoad(`${branch ?? ""}:${path}`, (signal) => repoApi.files(repo.id, { ref: branch ?? undefined, path: path || undefined }, signal));

  const go = (next: string) => {
    setPath(next);
    setOpen(null);
  };
  const data = listing.status === "ready" ? listing.data : null;
  const readme = data?.entries.find((e) => e.type === "file" && /^readme(\.(md|markdown))?$/i.test(e.name));
  const parts = path ? path.split("/") : [];

  if (listing.status === "loading") return <Loading label="Loading the files" />;
  if (listing.status === "error") return <Problem title="Couldn't load the files" message={listing.message} retry={reload} />;
  if (!data?.commit)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ArrowMixIcon />
          </EmptyMedia>
          <EmptyTitle>This repository is empty</EmptyTitle>
          <EmptyDescription>Push your first commit with Git.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button size="sm" onClick={onConnect}>
            Connect with Git
          </Button>
        </EmptyContent>
      </Empty>
    );

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <BranchSelect
          repo={repo}
          value={branch}
          onChange={(next) => {
            go("");
            onBranch(next);
          }}
        />
        <Button variant="ghost" size="sm" onClick={onCommits}>
          {data.commitCount} {data.commitCount === 1 ? "commit" : "commits"}
        </Button>
      </div>
      {parts.length > 0 && (
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <Button variant="link" size="xs" className="px-0" onClick={() => go("")}>
                {repo.name}
              </Button>
            </BreadcrumbItem>
            {parts.map((part, index) => (
              <span key={parts.slice(0, index + 1).join("/")} className="contents">
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  {index === parts.length - 1 ? (
                    <BreadcrumbPage>{part}</BreadcrumbPage>
                  ) : (
                    <Button variant="link" size="xs" className="px-0" onClick={() => go(parts.slice(0, index + 1).join("/"))}>
                      {part}
                    </Button>
                  )}
                </BreadcrumbItem>
              </span>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
      )}
      <Card>
        <CardContent>
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Last commit</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.entries.map((entry) => (
                <TableRow key={entry.path}>
                  <TableCell className="truncate">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="max-w-full justify-start"
                      disabled={entry.type === "submodule"}
                      onClick={() => (entry.type === "folder" ? go(entry.path) : setOpen(entry))}
                    >
                      {entry.type === "folder" ? <FolderIcon /> : <FileIcon />}
                      <span className="truncate">{entry.name}</span>
                    </Button>
                  </TableCell>
                  <TableCell className="truncate text-muted-foreground">{entry.lastCommit?.message.split("\n")[0] ?? ""}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      {readme && (
        <Card>
          <CardHeader>
            <CardTitle className="break-all">{readme.name}</CardTitle>
          </CardHeader>
          <CardContent>
            <FileBody key={`${branch}:${readme.path}:${data.commit.sha}`} repo={repo} branch={branch} path={readme.path} />
          </CardContent>
        </Card>
      )}
      {open && (
        <Dialog open onOpenChange={(next) => !next && setOpen(null)}>
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle className="break-all">{open.name}</DialogTitle>
              <DialogDescription className="break-words">
                {branch ?? repo.defaultBranch}
                {open.lastCommit ? ` · ${open.lastCommit.message}` : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-96 min-w-0 overflow-y-auto">
              <FileBody key={`${branch}:${open.path}`} repo={repo} branch={branch} path={open.path} />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
