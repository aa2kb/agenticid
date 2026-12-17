import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FieldDef } from "@/lib/databases/fields";
import { DragStateContext, FieldHeader, type HeaderActions } from "./field-header";

const field = (name: string): FieldDef => ({ id: `fld_${name}`, name, type: "short_text", key: `${name}__text`, label: name, required: false, default: null, settings: {}, position: 0, archived: false });

const actions = (): HeaderActions => ({
  sort: null,
  canEditSchema: false,
  onSort: vi.fn(),
  onMove: vi.fn(),
  onDragStart: vi.fn(),
  onDragOver: vi.fn(),
  onDrop: vi.fn(),
  onDragEnd: vi.fn(),
  onEdit: vi.fn(),
  onChangeType: vi.fn(),
  onArchive: vi.fn(),
});

afterEach(cleanup);

describe("FieldHeader drag and drop", () => {
  it("starts a drag from its handle and ends it", () => {
    const a = actions();
    render(<FieldHeader field={field("plan")} actions={a} />);
    const handle = screen.getByRole("button", { name: /Move plan/ });
    fireEvent.dragStart(handle, { dataTransfer: { setData: vi.fn(), effectAllowed: "" } });
    expect(a.onDragStart).toHaveBeenCalledWith("plan__text");
    fireEvent.dragEnd(handle);
    expect(a.onDragEnd).toHaveBeenCalled();
  });

  it("accepts a drop only while another column is being dragged, and reports it", () => {
    const a = actions();
    const { container } = render(
      <DragStateContext.Provider value={{ dragging: "owner__text", over: null }}>
        <FieldHeader field={field("plan")} actions={a} />
      </DragStateContext.Provider>,
    );
    const cell = container.firstElementChild as HTMLElement;
    const over = createEvent.dragOver(cell);
    fireEvent(cell, over);
    expect(over.defaultPrevented).toBe(true);
    expect(a.onDragOver).toHaveBeenCalledWith("plan__text");
    fireEvent.drop(cell);
    expect(a.onDrop).toHaveBeenCalledWith("plan__text");
  });

  it("does not accept a drag over the column that is being dragged, or when nothing is dragged", () => {
    const a = actions();
    const { container, rerender } = render(
      <DragStateContext.Provider value={{ dragging: "plan__text", over: null }}>
        <FieldHeader field={field("plan")} actions={a} />
      </DragStateContext.Provider>,
    );
    const cell = () => container.firstElementChild as HTMLElement;
    const own = createEvent.dragOver(cell());
    fireEvent(cell(), own);
    expect(own.defaultPrevented).toBe(false);
    rerender(
      <DragStateContext.Provider value={{ dragging: null, over: null }}>
        <FieldHeader field={field("plan")} actions={a} />
      </DragStateContext.Provider>,
    );
    const idle = createEvent.dragOver(cell());
    fireEvent(cell(), idle);
    expect(idle.defaultPrevented).toBe(false);
    expect(a.onDragOver).not.toHaveBeenCalled();
  });
});
