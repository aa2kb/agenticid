import { Link } from "@void/react";
import { buttonVariants } from "@/components/ui/button";
import { agentHref } from "@/lib/console/links";
import type { Console, ManagerRef } from "@/lib/console/types";

/** An agent's name, linked to its profile when it can be shown. */
export function AgentLink({ console, agent, id }: { console: Console; agent: ManagerRef; id?: string }) {
  if (!agent.slug)
    return (
      <span className="block truncate text-muted-foreground" title={agent.name}>
        {agent.name}
      </span>
    );
  // The negative margin lines the name up with the text around it (the link button has side padding).
  // The link button never shrinks by itself, so the wrapper lets it, and a long name ends in an ellipsis.
  return (
    <span className="-ml-2.5 inline-flex max-w-[calc(100%+0.625rem)] *:min-w-0 *:shrink">
      <Link id={id} href={agentHref(console, agent.slug)} title={agent.name} className={buttonVariants({ variant: "link", size: "sm" })}>
        <span className="truncate">{agent.name}</span>
      </Link>
    </span>
  );
}
