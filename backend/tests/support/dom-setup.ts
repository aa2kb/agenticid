import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

// jsdom lacks matchMedia (used by motion's reduced-motion check).
beforeEach(() => {
  if (typeof window.matchMedia === "function") return;
  vi.stubGlobal("matchMedia", (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** jsdom has no observers; animated React Bits blocks need inert stand-ins. */
class InertObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords() {
    return [];
  }
}
for (const name of ["IntersectionObserver", "ResizeObserver"]) {
  if (!(name in globalThis)) {
    Object.defineProperty(globalThis, name, {
      configurable: true,
      writable: true,
      value: InertObserver,
    });
  }
}

// jsdom has no layout; the command menu scrolls its highlighted row into view.
if (typeof Element !== "undefined") Element.prototype.scrollIntoView ??= () => {};

// Base UI scroll areas ask for running animations; jsdom has none.
Element.prototype.getAnimations ??= () => [];
