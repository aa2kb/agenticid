import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

import { InertMediaQuery } from "./inert-media-query";

// jsdom lacks matchMedia (used by motion's reduced-motion check).
beforeEach(() => {
  if (typeof window.matchMedia === "function") return;
  vi.stubGlobal("matchMedia", (query: string) => new InertMediaQuery(query));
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
  takeRecords(): never[] {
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

/** jsdom has no layout (the command menu scrolls its highlighted row into view) and no animations (Base UI scroll areas ask for them). */
const missingMethods = { scrollIntoView: (): void => {}, getAnimations: (): Animation[] => [] };
for (const [name, method] of Object.entries(missingMethods)) {
  if (!(name in Element.prototype)) Object.assign(Element.prototype, { [name]: method });
}
