import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AvatarEditor } from "@/components/teams/avatar-editor";
import { avatarSrc, type Avatar } from "@/lib/agent/avatar";

const start: Avatar = { shape: "soft", eyes: "oval", color: "rose" };
const open = () => fireEvent.click(screen.getByRole("button", { name: "Edit avatar" }));
const pressed = () => screen.getAllByRole("button", { pressed: true }).map((b) => b.getAttribute("aria-label"));

describe("Avatar editor", () => {
  it("offers shape, eyes and colour and starts on the current look", () => {
    render(<AvatarEditor name="Ada" value={start} applyLabel="Save avatar" onApply={vi.fn()} />);
    open();
    expect(pressed()).toEqual(["Shape Soft", "Eyes Oval", "Colour Rose"]);
    expect(screen.getByRole("button", { name: "Randomize" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save avatar" })).toBeTruthy();
  });

  it("applies the chosen look", async () => {
    const onApply = vi.fn(async () => {});
    render(<AvatarEditor name="Ada" value={start} applyLabel="Save avatar" onApply={onApply} />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "Shape Star" }));
    fireEvent.click(screen.getByRole("button", { name: "Colour Blue" }));
    fireEvent.click(screen.getByRole("button", { name: "Save avatar" }));
    await waitFor(() => expect(onApply).toHaveBeenCalledWith({ shape: "star", eyes: "oval", color: "blue" }));
  });

  it("discards the draft when it is dismissed", () => {
    const onApply = vi.fn();
    render(<AvatarEditor name="Ada" value={start} applyLabel="Save avatar" onApply={onApply} />);
    open();
    fireEvent.click(screen.getByRole("button", { name: "Shape Star" }));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    open();
    expect(pressed()).toContain("Shape Soft");
    expect(onApply).not.toHaveBeenCalled();
  });

  it("serves each look as an animated picture", () => {
    expect(avatarSrc(start)).toBe("/api/avatars/soft-rose-oval.svg");
  });
});
