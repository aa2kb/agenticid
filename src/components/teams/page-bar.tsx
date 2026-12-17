import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";

type Props = { label: string; from: number; to: number; total: number; hasPrevious: boolean; hasNext: boolean; onPrevious: () => void; onNext: () => void };

/** "1–10 of 37 agents" with Previous and Next. The list is read one page at a time, so there are no page numbers to jump to. */
export function PageBar({ label, from, to, total, hasPrevious, hasNext, onPrevious, onNext }: Props) {
  const step = (go: () => void, enabled: boolean) => (event: { preventDefault: () => void }) => {
    event.preventDefault();
    if (enabled) go();
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">{total ? `${from}–${to} of ${total} ${label}` : `0 ${label}`}</p>
      <Pagination className="mx-0 w-auto">
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious href="#previous" onClick={step(onPrevious, hasPrevious)} aria-disabled={!hasPrevious} tabIndex={hasPrevious ? 0 : -1} />
          </PaginationItem>
          <PaginationItem>
            <PaginationNext href="#next" onClick={step(onNext, hasNext)} aria-disabled={!hasNext} tabIndex={hasNext ? 0 : -1} />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}
