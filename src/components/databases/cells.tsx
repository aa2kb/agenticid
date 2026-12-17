import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { FieldDef } from "@/lib/databases/fields";
import type { Row } from "@/lib/databases/types";
import { type CellContext, cellText } from "./values";

const SAFE_URL = /^https?:\/\//i;
const muted = <span className="text-muted-foreground">-</span>;

/** Opens a web address or a mail draft. The addresses are checked first: only http(s) and a plain mailto are opened. */
function ExternalLink({ href, children }: { href: string; children: string }) {
  return (
    <Button
      variant="link"
      size="sm"
      className="h-auto min-w-0 justify-start p-0"
      title={href.startsWith("mailto:") ? `Write to ${children}` : `Open ${children}`}
      onClick={(event) => {
        event.stopPropagation();
        if (href.startsWith("mailto:")) window.location.href = href;
        else window.open(href, "_blank", "noopener,noreferrer");
      }}
    >
      <span className="truncate">{children}</span>
    </Button>
  );
}

/** One cell of the grid, by the field's type. Empty values show a dash, never a made-up zero. */
export function Cell({ field, row, context }: { field: FieldDef; row: Row; context: CellContext }) {
  const value = row.data[field.key] ?? null;
  if (field.type === "checkbox") {
    return value === null ? (
      muted
    ) : (
      <Badge variant={value ? "secondary" : "outline"}>
        {value ? "Yes" : "No"}
      </Badge>
    );
  }
  if (value === null || value === "") return muted;
  const text = cellText(field, value, context);
  switch (field.type) {
    case "single_select":
      return <Badge variant="secondary">{text}</Badge>;
    case "email":
      return <ExternalLink href={`mailto:${text}`}>{text}</ExternalLink>;
    case "url":
      return SAFE_URL.test(text) ? <ExternalLink href={text}>{text}</ExternalLink> : <span className="truncate">{text}</span>;
    case "integer":
    case "decimal":
      return <span className="truncate font-mono text-sm tabular-nums">{text}</span>;
    default:
      return <span className="truncate">{text}</span>;
  }
}
