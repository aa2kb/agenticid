import { useCallback, useEffect, useRef, useState } from "react";
import { avatarSrc, type Avatar } from "@/lib/agent/avatar";
import { motionMs, seedAt, type Motion } from "@/lib/agent/avatar-motion";
import { avatarSvg } from "@/server/agents/avatar-svg";

type Frame = "square" | "card";

/** A mouse (or pen) over an avatar may wake it. A finger never does, and neither does a visitor who asked for less motion. */
function canWake(event: { pointerType?: string }): boolean {
  if (event.pointerType !== "mouse" && event.pointerType !== "pen") return false;
  return !(typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

/**
 * A reaction is drawn in the browser and shown from its own one-off address, so that every play starts from its first frame
 * (the browser shares one animation clock between images of the same address, and a second play would start finished).
 */
function reactionUrl(look: Avatar, frame: Frame, motion: Motion): string {
  return URL.createObjectURL(new Blob([avatarSvg(look, frame, motion)], { type: "image/svg+xml" }));
}

/**
 * The picture of one avatar and the pointer handlers that wake it. The picture is still until the pointer is over it; then it
 * plays one "wake" picture (eyes open, a small glance), and after the pointer leaves, one "settle" picture (eyes back to rest).
 * Each avatar uses its own seed (from `key`), and the next wake of the same avatar another one, so neighbours never move alike.
 * `awake` is false while the avatar has never been hovered (and again after its look changes): the caller then shows `still`.
 */
export function useAvatarHover(look: Avatar, frame: Frame, key: string) {
  const [shown, setShown] = useState<string | null>(null);
  const wakes = useRef(0);
  const wokeAt = useRef(0);
  const current = useRef<Motion | null>(null);
  const hovering = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const urls = useRef<string[]>([]);
  const still = avatarSrc(look, frame);
  const lookRef = useRef(look);
  lookRef.current = look;

  const show = useCallback(
    (next: Motion | null) => {
      current.current = next;
      const url = next ? reactionUrl(lookRef.current, frame, next) : null;
      if (url) urls.current.push(url);
      setShown(url);
    },
    [frame],
  );

  // Free the pictures of earlier plays a little after they were replaced (the browser has them by then).
  useEffect(() => {
    if (shown === null) return;
    const old = urls.current.filter((u) => u !== shown);
    urls.current = [shown];
    const free = setTimeout(() => old.forEach((u) => URL.revokeObjectURL(u)), 2000);
    return () => clearTimeout(free);
  }, [shown]);

  // Another look (the editor picking a shape) starts from still again.
  useEffect(() => {
    clearTimeout(timer.current);
    hovering.current = false;
    show(null);
  }, [still, show]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  const onPointerEnter = useCallback(
    (event: { pointerType?: string }) => {
      if (!canWake(event)) return;
      hovering.current = true;
      clearTimeout(timer.current);
      // Back over an avatar that is still awake (the pointer left only a moment ago): keep it as it is.
      if (current.current?.kind === "wake") return;
      wokeAt.current = Date.now();
      const seed = seedAt(key, wakes.current);
      wakes.current += 1;
      show({ kind: "wake", seed });
    },
    [key, show],
  );

  const onPointerLeave = useCallback(
    (event: { pointerType?: string }) => {
      if (!hovering.current || (event.pointerType !== "mouse" && event.pointerType !== "pen")) return;
      hovering.current = false;
      const awake = current.current;
      if (awake?.kind !== "wake") return;
      // A wake always plays to its end before the settle, so the eyes never jump.
      const left = Math.max(0, motionMs(awake) - (Date.now() - wokeAt.current));
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (!hovering.current) show({ kind: "settle", seed: awake.seed });
      }, left);
    },
    [show],
  );

  return { src: shown ?? still, still, awake: shown !== null, handlers: { onPointerEnter, onPointerLeave } };
}
