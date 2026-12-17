import { useState } from "react";
import { useItemBase } from "@/components/items/item-base";
import { ItemQuickView } from "@/components/items/item-quick-view";
import { Button } from "@/components/ui/button";
import { ArrowRightIcon as MaximizeIcon } from "@/components/icons";

/**
 * The way from a list screen to an item's permanent link and discussion: opens the quick view over the list (so closing it
 * leaves the list as it was); the quick view's "Open full page" goes on to the item's own page.
 */
export function ItemLinkButton({ itemRef, agent, size = "sm" }: { itemRef: string; agent: string | null; size?: "xs" | "sm" }) {
  const base = useItemBase();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size={size} onClick={() => setOpen(true)}>
        <MaximizeIcon /> Link and comments
      </Button>
      <ItemQuickView itemRef={open ? itemRef : null} agent={agent} base={base} onClose={() => setOpen(false)} />
    </>
  );
}
