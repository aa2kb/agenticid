import { useRouter } from "@void/react";
import type { FormEvent } from "react";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { inboxHref } from "@/lib/console/links";
import type { Console, InboxData } from "@/lib/console/types";

const ALL = "all";

/** Which agent's mail, and a search of subjects and senders (Enter or the Search button). Both live in the address, so Back works. */
export function InboxToolbar({ console, inbox }: { console: Console; inbox: InboxData }) {
  const router = useRouter();
  const items = [{ value: ALL, label: "All agents" }, ...inbox.agents.map((a) => ({ value: a.slug, label: a.name }))];

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = String(new FormData(event.currentTarget).get("q") ?? "").trim();
    void router.visit(inboxHref(console, { agent: inbox.agentFilter, q }));
  };

  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      <Select
        items={items}
        value={inbox.agentFilter ?? ALL}
        onValueChange={(value) => void router.visit(inboxHref(console, { agent: value === ALL ? null : (value as string), q: inbox.q }))}
      >
        <SelectTrigger aria-label="Filter by agent" className="w-full min-w-0 sm:w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <form role="search" onSubmit={search} className="min-w-0 sm:w-80">
        <InputGroup>
          <InputGroupInput
            key={inbox.q}
            type="search"
            name="q"
            defaultValue={inbox.q}
            maxLength={100}
            aria-label="Search subject or sender"
            placeholder="Search subject or sender"
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton type="submit" variant="secondary" aria-label="Search mail">
              Search
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </form>
    </div>
  );
}
