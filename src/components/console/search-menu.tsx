import { useRouter } from "@void/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { agentHref, type ScreenHref } from "@/lib/console/links";
import { pagesFor } from "@/lib/console/nav";
import type { Console } from "@/lib/console/types";
import { SearchIcon as MagnifierIcon } from "@/components/icons";

/** Command-K: jump to a page, or to one of the workspace's agents by name or address. */
export function SearchMenu({ console }: { console: Console }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const go = (href: ScreenHref | ReturnType<typeof agentHref>) => {
    setOpen(false);
    void router.visit(href);
  };

  return (
    <>
      <Button variant="ghost" size="icon" aria-label="Search" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <MagnifierIcon />
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title="Search" description="Pages and agents">
        <Command>
          <CommandInput aria-label="Search pages and agents" placeholder="Search" />
          <CommandList>
            <CommandEmpty>No results.</CommandEmpty>
            <CommandGroup heading="Pages">
              {pagesFor(console).map(({ title, href, Icon }) => (
                <CommandItem key={title} onSelect={() => go(href(console))}>
                  <Icon />
                  {title}
                </CommandItem>
              ))}
            </CommandGroup>
            {console.agents.length > 0 && (
              <CommandGroup heading="Agents">
                {console.agents.map((agent) => (
                  <CommandItem key={agent.slug} value={agent.address} keywords={[agent.name]} onSelect={() => go(agentHref(console, agent.slug))}>
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate">{agent.name}</span>
                      <span className="truncate text-xs text-muted-foreground">{agent.address}</span>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
