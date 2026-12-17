import { Link } from "@void/react";
import { ItemComments } from "@/components/items/item-comments";
import { inBase, useItem } from "@/components/items/use-item";
import { Badge } from "@/components/reui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { ItemDetails } from "@/components/items/item-details";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { CopyLinkButton } from "@/components/items/copy-link-button";
import { ArrowRightIcon as MaximizeIcon } from "@/components/icons";

/**
 * The quick view of an item: a side panel over the list the person is on, with the same details and the same discussion as the
 * item's full page. Closing it leaves the list exactly as it was (it never navigates).
 */
export function ItemQuickView({
  itemRef,
  agent,
  base,
  onClose,
}: {
  itemRef: string | null;
  agent: string | null;
  base: string;
  onClose: () => void;
}) {
  return (
    <Sheet open={itemRef !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        className="w-full overflow-y-auto sm:max-w-md"
        aria-describedby={undefined}
      >
        {itemRef && <Body itemRef={itemRef} agent={agent} base={base} />}
      </SheetContent>
    </Sheet>
  );
}

function Body({
  itemRef,
  agent,
  base,
}: {
  itemRef: string;
  agent: string | null;
  base: string;
}) {
  const { item, error } = useItem(itemRef, agent);
  const full = inBase(`/app/items/${itemRef}`, base);
  return (
    <>
      <SheetHeader>
        {item ? (
          <>
            <Badge variant="primary-light" className="self-start">
              {item.typeLabel}
            </Badge>
            <SheetTitle className="break-words">{item.title}</SheetTitle>
            <SheetDescription>{item.subtitle}</SheetDescription>
          </>
        ) : (
          <>
            <SheetTitle>{error ? "Not available" : "Opening…"}</SheetTitle>
            <SheetDescription className="sr-only">
              Quick view of the item
            </SheetDescription>
          </>
        )}
      </SheetHeader>
      <div className="flex min-w-0 flex-col gap-4 px-4 pb-4">
        {error && (
          <Alert>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {!item && !error && <Skeleton className="h-20" />}
        {item && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={full} className={buttonVariants({ size: "sm" })}>
                <MaximizeIcon /> Open full page
              </Link>
              <CopyLinkButton url={item.url} />
            </div>
            {item.details.length > 0 && (
              <ItemDetails details={item.details.slice(0, 6)} />
            )}
            <ItemComments
              itemRef={itemRef}
              agent={agent}
              canComment={item.access.comment}
            />
          </>
        )}
      </div>
    </>
  );
}
