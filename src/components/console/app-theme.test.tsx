import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppTheme, useAppTheme } from "@/components/console/app-theme";

/** Reports what the theme chose, so a test can read it as text. */
function Reading() {
  const { appearance, preference, density } = useAppTheme();
  return <p>{`${appearance}/${preference}/${density}`}</p>;
}

function deviceIs(dark: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: dark && query.includes("dark"), media: query, addEventListener: () => {}, removeEventListener: () => {} }));
}

const root = () => document.documentElement.classList;

describe("the app theme", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, "", "/");
    root().remove("dark", "theme-agentframe", "density-compact");
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("follows a dark device until the person chooses", async () => {
    deviceIs(true);
    render(<AppTheme><Reading /></AppTheme>);
    expect(await screen.findByText("dark/system/default")).toBeTruthy();
    expect(root().contains("theme-agentframe") && root().contains("dark")).toBe(true);
  });

  it("follows a light device", async () => {
    deviceIs(false);
    render(<AppTheme><Reading /></AppTheme>);
    expect(await screen.findByText("light/system/default")).toBeTruthy();
    expect(root().contains("dark")).toBe(false);
  });

  it("uses the kept choice, the one the website's theme switch also keeps", async () => {
    deviceIs(true);
    window.localStorage.setItem("theme", "light");
    window.localStorage.setItem("agenticid-density", "compact");
    render(<AppTheme><Reading /></AppTheme>);
    expect(await screen.findByText("light/light/compact")).toBeTruthy();
    expect(root().contains("dark")).toBe(false);
    expect(root().contains("density-compact")).toBe(true);
  });

  it("lets a review link win without changing what was kept", async () => {
    deviceIs(false);
    window.localStorage.setItem("theme", "light");
    window.history.replaceState({}, "", "/?theme=dark&density=compact");
    render(<AppTheme><Reading /></AppTheme>);
    expect(await screen.findByText("dark/dark/compact")).toBeTruthy();
    expect(window.localStorage.getItem("theme")).toBe("light");
  });

  it("ignores values it does not know", async () => {
    deviceIs(false);
    window.localStorage.setItem("theme", "purple");
    render(<AppTheme><Reading /></AppTheme>);
    expect(await screen.findByText("light/system/default")).toBeTruthy();
  });

  it("takes its classes off the page when it leaves, so the docs and the landing keep their own", async () => {
    deviceIs(false);
    const { unmount } = render(<AppTheme><Reading /></AppTheme>);
    await screen.findByText("light/system/default");
    unmount();
    expect(root().contains("theme-agentframe")).toBe(false);
    expect(root().contains("dark")).toBe(true);
  });

  it("shares one choice with a theme inside a theme", async () => {
    deviceIs(true);
    render(<AppTheme><AppTheme><Reading /></AppTheme></AppTheme>);
    expect(await screen.findByText("dark/system/default")).toBeTruthy();
    expect(document.querySelectorAll("style").length).toBe(1);
  });
});
