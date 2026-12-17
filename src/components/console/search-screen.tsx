import { Link, useRouter } from "@void/react";
import { useEffect, useState, type FormEvent } from "react";
import { inBase } from "@/components/items/use-item";
import { Badge } from "@/components/reui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { formatTime } from "@/lib/console/format";
import { searchHref } from "@/lib/console/links";
import type { Console } from "@/lib/console/types";
import { SCOPES, searchErrorText, searchWorkspace, type SearchPage, type SearchResult } from "@/lib/search/api";
import { FilterFunnelIcon as FilterSearchIcon } from "@/components/icons";
import { SearchIcon as MagnifierIcon } from "@/components/icons";
import { ConsoleShell } from "./console-shell";

type Props = { console: Console; q: string; scope: string };

/** The menu's value for "all sources" (a radio item needs a non-empty value). */
const ALL = "all";

type State =
  | { phase: "idle" }
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "done"; page: SearchPage; results: SearchResult[]; more: boolean };

/** `in:drive …` typed at the start of the query is the same as choosing that scope; the server reads it, so it is left in the text. */
const where = (scope: string, label: string | null) => SCOPES.find((s) => s.value === scope)?.label ?? label ?? "Chosen place";

function Row({ result, base }: { result: SearchResult; base: string }) {
  const parents = result.path.map((p) => p.label).join(" / ");
  return (
    <Item variant="outline" render={<Link href={inBase(result.link, base)} />}>
      <ItemContent>
        <ItemTitle className="flex-wrap">
          <span className="break-words">{result.title}</span>
          <Badge variant="secondary" size="sm">
            {result.typeLabel}
          </Badge>
        </ItemTitle>
        {result.snippet && <ItemDescription>{result.snippet}</ItemDescription>}
        <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          {parents && <span className="min-w-0 break-words">{parents}</span>}
          {result.date && <span>{formatTime(Date.parse(result.date))}</span>}
        </p>
      </ItemContent>
    </Item>
  );
}

function Placeholder({ title, text }: { title: string; text?: string }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <MagnifierIcon />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {text && <EmptyDescription>{text}</EmptyDescription>}
      </EmptyHeader>
    </Empty>
  );
}

/**
 * Workspace search: one box, Enter or the magnifier searches, and the scope menu sits inside the left edge of the box
 * . The query and scope are in the address, so opening a result and going back
 * keeps both. Every result links to the item's permanent link.
 */
/** The box and the scope menu. It is keyed by the address's query and scope, so a new search or Back brings both into the box. */
function SearchBox({ q, scope, resolvedLabel, shell }: { q: string; scope: string; resolvedLabel: string | null; shell: Console }) {
  const router = useRouter();
  const [text, setText] = useState(q);
  const [chosen, setChosen] = useState(scope);
  const label = where(chosen, chosen === scope ? resolvedLabel : null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = text.trim();
    if (query) void router.visit(searchHref({ q: query, in: chosen }, shell));
  };

  return (
    <form role="search" onSubmit={submit}>
      <InputGroup>
        <InputGroupAddon align="inline-start">
          <DropdownMenu>
            <DropdownMenuTrigger render={<InputGroupButton variant="ghost" aria-label={`Search in: ${label}`} title={`Search in: ${label}`} />}>
              <FilterSearchIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-44">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Search in</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={chosen || ALL} onValueChange={(value) => setChosen(value === ALL ? "" : value)}>
                  {SCOPES.map((s) => (
                    <DropdownMenuRadioItem key={s.value || ALL} value={s.value || ALL}>
                      {s.label}
                    </DropdownMenuRadioItem>
                  ))}
                  {chosen && !SCOPES.some((s) => s.value === chosen) && <DropdownMenuRadioItem value={chosen}>{label}</DropdownMenuRadioItem>}
                </DropdownMenuRadioGroup>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </InputGroupAddon>
        <InputGroupInput
          type="search"
          name="q"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={200}
          autoFocus
          aria-label="Search the workspace"
          placeholder={chosen ? `Search in ${label}` : "Search files, mail, rows, tasks, events and agents"}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton type="submit" size="icon-xs" variant="secondary" aria-label="Search">
            <MagnifierIcon />
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
    </form>
  );
}

/**
 * Workspace search: one box, Enter or the magnifier searches, and the scope menu sits inside the left edge of the box
 * . The query and scope are in the address, so opening a result and going back
 * keeps both. Every result links to the item's permanent link.
 */
export function SearchScreen({ console, q, scope }: Props) {
  const [state, setState] = useState<State>(q.trim() ? { phase: "loading" } : { phase: "idle" });
  const [more, setMore] = useState(false);

  useEffect(() => {
    if (!q.trim()) {
      setState({ phase: "idle" });
      return;
    }
    const stop = new AbortController();
    setState({ phase: "loading" });
    searchWorkspace({ query: q, scope }, stop.signal).then(
      (page) => setState({ phase: "done", page, results: page.results, more: page.next !== null }),
      (error: unknown) => {
        if (!stop.signal.aborted) setState({ phase: "error", message: searchErrorText(error) });
      },
    );
    return () => stop.abort();
  }, [q, scope]);

  const loadMore = () => {
    if (state.phase !== "done" || !state.page.next) return;
    const { page, results } = state;
    setMore(true);
    searchWorkspace({ query: q, scope, cursor: page.next }).then(
      (next) => setState({ phase: "done", page: next, results: [...results, ...next.results], more: next.next !== null }),
      (error: unknown) => setState({ phase: "error", message: searchErrorText(error) }),
    ).finally(() => setMore(false));
  };

  return (
    <ConsoleShell console={console} section="Search" narrow>
      <SearchBox key={`${q}\u0000${scope}`} q={q} scope={scope} resolvedLabel={state.phase === "done" ? state.page.scope.label : null} shell={console} />

      {state.phase === "idle" && <Placeholder title="Search your workspace" text="Looks through everything you can open now, by keyword and by meaning." />}
      {state.phase === "loading" && (
        <div className="flex flex-col gap-2" role="status" aria-label="Searching">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      )}
      {state.phase === "error" && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}
      {state.phase === "done" && state.results.length === 0 && (
        <Placeholder title={`No results for "${q}"`} text={state.page.scope.value === "all" ? "Nothing you can open matches. Try other words." : `Nothing in ${state.page.scope.label} matches. Try other words or search in All sources.`} />
      )}
      {state.phase === "done" && state.results.length > 0 && (
        <>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {`Results in ${state.page.scope.label}, best match first`}
          </p>
          <ItemGroup className="gap-2">
            {state.results.map((result) => (
              <Row key={result.ref} result={result} base={console.basePath} />
            ))}
          </ItemGroup>
          {state.more && (
            <Button variant="outline" className="self-center" onClick={loadMore} disabled={more}>
              {more && <Spinner />} Show more
            </Button>
          )}
        </>
      )}
    </ConsoleShell>
  );
}
