import { createContext, type DragEvent, type KeyboardEvent, useContext } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TYPE_LABELS, type FieldDef } from "@/lib/databases/fields";
import { type Sort, sortable } from "@/lib/databases/view";
import { ArrowUpIcon } from "@/components/icons";
import { ChevronDownIcon as ChevronsUpDownIcon } from "@/components/icons";
import { ThreeDotsMenuHorizontalIcon as DotsHorizontalIcon } from "@/components/icons";
import { TypeIcon } from "./type-icon";
import { columnLabel } from "./values";

/**
 * The column being dragged and the one it is over, for the drop mark. It travels in its own context, not in
 * `HeaderActions`: the actions feed the column definitions, and changing those while a drag runs would replace every
 * header in the page, so the browser would lose the dragged handle and the drop target and never deliver the drop.
 */
export type DragState = { dragging: string | null; over: string | null };
export const DragStateContext = createContext<DragState>({ dragging: null, over: null });

export type HeaderActions = {
  sort: Sort;
  canEditSchema: boolean;
  onSort: (key: string, direction: "asc" | "desc" | "none") => void;
  onMove: (key: string, by: -1 | 1) => void;
  onDragStart: (key: string) => void;
  onDragOver: (key: string) => void;
  onDrop: (key: string) => void;
  onDragEnd: () => void;
  onEdit: (field: FieldDef) => void;
  onChangeType: (field: FieldDef) => void;
  onArchive: (field: FieldDef) => void;
};

/**
 * The header of one field's column: a handle to drag it (or Alt + arrow keys), the label with its type mark that sorts
 * on click, and a menu. The full column key is in the tooltip; requests always use it, never the label.
 */
export function FieldHeader({ field, actions }: { field: FieldDef; actions: HeaderActions }) {
  const { dragging, over } = useContext(DragStateContext);
  const label = columnLabel(field);
  const sorted = actions.sort?.key === field.key ? (actions.sort.desc ? "desc" : "asc") : "none";
  const canSort = sortable(field);
  const target = over === field.key && dragging !== field.key;
  const onKeyDown = (event: KeyboardEvent) => {
    if (!event.altKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    event.preventDefault();
    actions.onMove(field.key, event.key === "ArrowLeft" ? -1 : 1);
  };
  return (
    <div
      className={`flex min-w-0 items-center gap-0.5 ${target ? "text-primary" : ""}`}
      onDragOver={(event: DragEvent) => {
        if (dragging && dragging !== field.key) {
          event.preventDefault();
          actions.onDragOver(field.key);
        }
      }}
      onDrop={(event: DragEvent) => {
        event.preventDefault();
        actions.onDrop(field.key);
      }}
    >
      <Button
        variant="ghost"
        size="icon-xs"
        draggable
        aria-label={`Move ${label} column`}
        aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
        title="Drag to reorder, or press Alt with the left or right arrow"
        onDragStart={(event: DragEvent) => {
          event.dataTransfer.setData("text/plain", field.key);
          event.dataTransfer.effectAllowed = "move";
          actions.onDragStart(field.key);
        }}
        onDragEnd={actions.onDragEnd}
        onKeyDown={onKeyDown}
      >
        <ChevronsUpDownIcon className="size-3.5 rotate-90" />
      </Button>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="xs"
              className="min-w-0 flex-1 justify-start px-1"
              disabled={!canSort}
              aria-label={canSort ? `${label}, ${TYPE_LABELS[field.type]}. Sort ${sorted === "asc" ? "descending" : sorted === "desc" ? "off" : "ascending"}` : `${label}, ${TYPE_LABELS[field.type]}`}
              onClick={() => actions.onSort(field.key, sorted === "none" ? "asc" : sorted === "asc" ? "desc" : "none")}
            />
          }
        >
          <TypeIcon type={field.type} className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate">{label}</span>
          {sorted !== "none" && <ArrowUpIcon className={`size-3.5 shrink-0 ${sorted === "desc" ? "rotate-180" : ""}`} />}
        </TooltipTrigger>
        <TooltipContent>
          <p className="font-medium">{label}</p>
          <p>
            {TYPE_LABELS[field.type]}
            {field.required ? ", required" : ""}
          </p>
          <p className="font-mono">{field.key}</p>
        </TooltipContent>
      </Tooltip>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-xs" aria-label={`${label} column menu`} />}>
          <DotsHorizontalIcon className="size-3.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {canSort && (
            <>
              <DropdownMenuItem onClick={() => actions.onSort(field.key, "asc")}>Sort ascending</DropdownMenuItem>
              <DropdownMenuItem onClick={() => actions.onSort(field.key, "desc")}>Sort descending</DropdownMenuItem>
              {sorted !== "none" && <DropdownMenuItem onClick={() => actions.onSort(field.key, "none")}>Clear sort</DropdownMenuItem>}
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem onClick={() => actions.onMove(field.key, -1)}>Move left</DropdownMenuItem>
          <DropdownMenuItem onClick={() => actions.onMove(field.key, 1)}>Move right</DropdownMenuItem>
          {actions.canEditSchema && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => actions.onEdit(field)}>Rename or edit field</DropdownMenuItem>
              <DropdownMenuItem onClick={() => actions.onChangeType(field)}>Change type</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => actions.onArchive(field)}>
                Archive field
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
