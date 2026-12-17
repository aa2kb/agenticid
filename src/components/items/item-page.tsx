import { Link } from "@void/react";
import { useRef, useState } from "react";
import { CopyLinkButton } from "@/components/items/copy-link-button";
import { ConsoleShell } from "@/components/console/console-shell";
import { ItemComments } from "@/components/items/item-comments";
import { inBase, useItem } from "@/components/items/use-item";
import { Badge } from "@/components/reui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { buttonVariants } from "@/components/ui/button";
import { ItemDetails } from "@/components/items/item-details";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { homeHref } from "@/lib/console/links";
import type { Section } from "@/lib/console/nav";
import type { Console } from "@/lib/console/types";
import type { Item, ItemArea } from "@/lib/items/api";
import { ArrowLeftIcon } from "@/components/icons";

const SECTION: Record<ItemArea, Section> = {
  agents: "Agents",
  "org-chart": "Org chart",
  databases: "Databases",
  drive: "Drive",
  tasks: "Tasks",
  calendar: "Calendar",
  inbox: "Inbox",
};

export type ItemPageProps = {
  console: Console;
  agent: string | null;
  itemRef: string;
};

/** Back goes where the person came from when that was this app (so the list keeps its filters, sort and place); a fresh link goes up to the parent. */
function BackLink({ parent, base }: { parent: Item["parent"]; base: string }) {
  const href = inBase(parent.path, base);
  return (
    <Link
      href={href}
      className={buttonVariants({ variant: "outline", size: "sm" })}
      onClick={(event) => {
        const fromApp =
          typeof document !== "undefined" &&
          document.referrer.startsWith(window.location.origin) &&
          window.history.length > 1;
        if (fromApp) {
          event.preventDefault();
          window.history.back();
        }
      }}
    >
      <ArrowLeftIcon /> Back to {parent.label}
    </Link>
  );
}

function Crumbs({ item, console }: { item: Item; console: Console }) {
  return (
    <Breadcrumb>
      <BreadcrumbList>
        {item.breadcrumbs.map((c, i) => (
          <span key={`${c.path}-${i}`} className="contents">
            {i > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem>
              {i === item.breadcrumbs.length - 1 ? (
                <BreadcrumbPage>{c.label}</BreadcrumbPage>
              ) : (
                <BreadcrumbLink
                  render={<Link href={inBase(c.path, console.basePath)} />}
                >
                  {c.label}
                </BreadcrumbLink>
              )}
            </BreadcrumbItem>
          </span>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

function Loaded({
  item,
  console,
  agent,
}: {
  item: Item;
  console: Console;
  agent: string | null;
}) {
  const comments = useRef<HTMLElement>(null);
  const area = SECTION[item.area];
  const native = item.nativePath
    ? inBase(item.nativePath, console.basePath)
    : null;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Crumbs item={item} console={console} />
      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <CardHeader className="gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="primary-light">{item.typeLabel}</Badge>
                <span className="lg:hidden">
                  <Link
                    href="#comments"
                    onClick={(event) => {
                      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                      // The router scrolls to the fragment but leaves focus on this link.
                      comments.current?.focus({ preventScroll: true });
                    }}
                    className={buttonVariants({ variant: "link", size: "xs" })}
                  >
                    Jump to comments
                  </Link>
                </span>
              </div>
              <CardTitle className="text-xl break-words">
                {item.title}
              </CardTitle>
              {item.subtitle && (
                <p className="text-sm text-muted-foreground">{item.subtitle}</p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <BackLink parent={item.parent} base={console.basePath} />
                {native && (
                  <Link
                    href={native}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    Open in {area}
                  </Link>
                )}
                <CopyLinkButton url={item.url} />
              </div>
            </CardHeader>
          </Card>
          {item.details.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Details</CardTitle>
              </CardHeader>
              <CardContent>
                <ItemDetails details={item.details} columns />
              </CardContent>
            </Card>
          )}
          {item.chips.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Overview</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {item.chips.map((chip) => (
                  <Badge key={chip.label} variant="outline">
                    {chip.label}: {chip.value}
                  </Badge>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
        <div
          id="comments"
          className="min-w-0 scroll-mt-16 lg:sticky lg:top-4 lg:self-start"
        >
          <ItemComments
            ref={comments}
            itemRef={item.ref}
            agent={agent}
            canComment={item.access.comment}
          />
        </div>
      </div>
    </div>
  );
}

/** The full page of one workspace item, composed from the approved mockup (mockups/29 in the Business Executive's repo): header card, details, overview and the discussion beside them. */
export function ItemPage({ console, agent, itemRef }: ItemPageProps) {
  const { item, error, missing } = useItem(itemRef, agent);
  const [section] = useState<Section>("Home");
  return (
    <ConsoleShell
      console={console}
      section={item ? SECTION[item.area] : section}
      crumb={item?.title ?? "Item"}
      narrow={false}
    >
      {item ? (
        <Loaded item={item} console={console} agent={agent} />
      ) : error ? (
        <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
          <Alert>
            <AlertDescription>
              {missing
                ? "This item isn't available. It may have been removed, or you may no longer have access to it."
                : error}
            </AlertDescription>
          </Alert>
          <div>
            <Link
              href={homeHref(console)}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ArrowLeftIcon /> Back to Home
            </Link>
          </div>
        </div>
      ) : (
        <Skeleton className="h-48" />
      )}
    </ConsoleShell>
  );
}
