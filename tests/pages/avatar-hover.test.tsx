import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentAvatar } from "@/components/teams/agent-avatar";
import { useAvatarHover } from "@/hooks/use-avatar-hover";
import type { Avatar } from "@/lib/agent/avatar";
import { motionMs, seedAt, type MotionKind } from "@/lib/agent/avatar-motion";
import { avatarSvg } from "@/server/agents/avatar-svg";

const look: Avatar = { shape: "cloud", eyes: "oval", color: "violet" };
const names = ["Ada", "Bob", "Cy", "Dee"];

/** Every reaction picture is drawn in the browser and shown from its own address; the test keeps what was drawn at each. */
const drawn = new Map<string, Blob>();
let counter = 0;
/** The reaction picture of an avatar (its SVG text), or null while it shows only its still picture. */
async function reaction(root: HTMLElement): Promise<string | null> {
  const src = root.querySelector<HTMLImageElement>("img[src^='blob:']")?.getAttribute("src");
  return src ? drawn.get(src)!.text() : null;
}
const expected = (kind: MotionKind, seed: number) => avatarSvg(look, "square", { kind, seed });
const avatars = () => screen.getAllByTestId("avatar");
const mouse = { pointerType: "mouse" };

function Row() {
  return (
    <div>
      {names.map((name) => (
        <div key={name} data-testid="avatar">
          <AgentAvatar name={name} look={look} />
        </div>
      ))}
    </div>
  );
}
/** The Avatar root receives the pointer events; fire them on the element the user would be over. */
const over = (index: number) => avatars()[index]!.querySelector<HTMLElement>("[data-slot=avatar]")!;

function mockMotionPreference(reduce: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduce && query.includes("prefers-reduced-motion"), media: query, addEventListener() {}, removeEventListener() {} }));
}

beforeEach(() => {
  vi.useFakeTimers();
  mockMotionPreference(false);
  drawn.clear();
  URL.createObjectURL = (blob: Blob) => {
    const url = `blob:test/${counter++}`;
    drawn.set(url, blob);
    return url;
  };
  URL.revokeObjectURL = () => {};
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("avatar hover", () => {
  it("is completely still until the pointer is over it", async () => {
    render(<Row />);
    for (const a of avatars()) expect(await reaction(a)).toBeNull();
    act(() => vi.advanceTimersByTime(60_000));
    for (const a of avatars()) expect(await reaction(a)).toBeNull();
    expect(drawn.size).toBe(0);
  });

  it("wakes only the avatar under the pointer, and the neighbours stay still", async () => {
    render(<Row />);
    fireEvent.pointerEnter(over(1), mouse);
    expect(await reaction(avatars()[1]!)).toBe(expected("wake", seedAt("Bob", 0)));
    for (const i of [0, 2, 3]) expect(await reaction(avatars()[i]!)).toBeNull();
    expect(drawn.size).toBe(1);
  });

  it("gives neighbours different reactions", async () => {
    render(<Row />);
    names.forEach((_, i) => fireEvent.pointerEnter(over(i), mouse));
    const svgs = await Promise.all(avatars().map((a) => reaction(a)));
    expect(svgs).toEqual(names.map((n) => expected("wake", seedAt(n, 0))));
    expect(new Set(svgs).size).toBe(names.length);
  });

  it("plays the wake to its end, then settles when the pointer has left", async () => {
    render(<Row />);
    const seed = seedAt("Ada", 0);
    fireEvent.pointerEnter(over(0), mouse);
    act(() => vi.advanceTimersByTime(300));
    fireEvent.pointerLeave(over(0), mouse); // leaves while the wake is still playing
    expect(await reaction(avatars()[0]!)).toBe(expected("wake", seed)); // it is not cut short
    act(() => vi.advanceTimersByTime(motionMs({ kind: "wake", seed }) - 300 + 5));
    expect(await reaction(avatars()[0]!)).toBe(expected("settle", seed));
  });

  it("settles at once when the pointer leaves after the wake is over", async () => {
    render(<Row />);
    fireEvent.pointerEnter(over(0), mouse);
    act(() => vi.advanceTimersByTime(5000));
    fireEvent.pointerLeave(over(0), mouse);
    act(() => vi.advanceTimersByTime(1));
    expect(await reaction(avatars()[0]!)).toBe(expected("settle", seedAt("Ada", 0)));
  });

  it("reacts differently on every hover of the same avatar, and stays still between", async () => {
    render(<Row />);
    const seen: (string | null)[] = [];
    for (let n = 0; n < 4; n++) {
      fireEvent.pointerEnter(over(0), mouse);
      seen.push(await reaction(avatars()[0]!));
      act(() => vi.advanceTimersByTime(5000));
      fireEvent.pointerLeave(over(0), mouse);
      act(() => vi.advanceTimersByTime(1));
      expect(await reaction(avatars()[0]!)).toBe(expected("settle", seedAt("Ada", n)));
      const drawnSoFar = drawn.size;
      act(() => vi.advanceTimersByTime(60_000)); // nothing else plays by itself
      expect(drawn.size).toBe(drawnSoFar);
      expect(await reaction(avatars()[0]!)).toBe(expected("settle", seedAt("Ada", n)));
    }
    expect(seen).toEqual([0, 1, 2, 3].map((n) => expected("wake", seedAt("Ada", n))));
    expect(new Set(seen).size).toBe(4);
    for (const i of [1, 2, 3]) expect(await reaction(avatars()[i]!)).toBeNull();
  });

  it("keeps an avatar awake when the pointer comes straight back", async () => {
    render(<Row />);
    fireEvent.pointerEnter(over(0), mouse);
    act(() => vi.advanceTimersByTime(5000));
    fireEvent.pointerLeave(over(0), mouse);
    fireEvent.pointerEnter(over(0), mouse);
    act(() => vi.advanceTimersByTime(1000));
    expect(await reaction(avatars()[0]!)).toBe(expected("wake", seedAt("Ada", 0)));
    expect(drawn.size).toBe(1);
  });

  it("does nothing for a finger", async () => {
    render(<Row />);
    fireEvent.pointerEnter(over(0), { pointerType: "touch" });
    fireEvent.pointerLeave(over(0), { pointerType: "touch" });
    for (const a of avatars()) expect(await reaction(a)).toBeNull();
    expect(drawn.size).toBe(0);
  });

  it("does nothing when less motion is asked for", async () => {
    mockMotionPreference(true);
    render(<Row />);
    fireEvent.pointerEnter(over(0), mouse);
    act(() => vi.advanceTimersByTime(5000));
    for (const a of avatars()) expect(await reaction(a)).toBeNull();
    expect(drawn.size).toBe(0);
  });

  it("starts from still again when the look changes", () => {
    function Probe({ value }: { value: Avatar }) {
      const hover = useAvatarHover(value, "square", "ada");
      return (
        <button data-testid="probe" data-src={hover.src} data-awake={String(hover.awake)} onPointerEnter={(e) => hover.handlers.onPointerEnter(e)}>
          x
        </button>
      );
    }
    const { rerender } = render(<Probe value={look} />);
    fireEvent.pointerEnter(screen.getByTestId("probe"), mouse);
    expect(screen.getByTestId("probe").dataset.awake).toBe("true");
    rerender(<Probe value={{ ...look, shape: "star" }} />);
    expect(screen.getByTestId("probe").dataset.awake).toBe("false");
    expect(screen.getByTestId("probe").dataset.src).toBe("/api/avatars/star-violet-oval.svg");
  });
});
