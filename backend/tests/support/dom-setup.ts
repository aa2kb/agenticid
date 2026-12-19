import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// jsdom lacks matchMedia (used by motion's reduced-motion check).
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

afterEach(() => cleanup());

/** jsdom has no observers; animated React Bits blocks need inert stand-ins. */
class InertObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
globalThis.IntersectionObserver ??= InertObserver as unknown as typeof IntersectionObserver;
globalThis.ResizeObserver ??= InertObserver as unknown as typeof ResizeObserver;

// jsdom has no layout; the command menu scrolls its highlighted row into view.
if (typeof Element !== "undefined") Element.prototype.scrollIntoView ??= () => {};

// Base UI scroll areas ask for running animations; jsdom has none.
Element.prototype.getAnimations ??= () => [];
