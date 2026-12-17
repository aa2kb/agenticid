import { describe, expect, it } from "vitest";
import { pagesFor } from "./nav";
import { SAMPLE_CONSOLE } from "@/lib/demo/data";
import type { Console } from "./types";

describe("console pages", () => {
  it("lists Drive in the signed-in console, with a real address", () => {
    const live = { ...SAMPLE_CONSOLE, mode: "live", basePath: "/app" } as Console;
    const drive = pagesFor(live).find((page) => page.title === "Drive");
    expect(drive?.href(live)).toBe("/app/drive");
  });

  it("leaves Drive out of the sample console, which has no Drive page", () => {
    expect(pagesFor(SAMPLE_CONSOLE).map((page) => page.title)).toEqual(["Home", "Agents", "Inbox", "Settings"]);
  });
});

describe("design preview console", () => {
  const preview = { ...SAMPLE_CONSOLE, basePath: "/preview/agentframe-app" } as Console;

  it("lists Drive, Databases, Calendar and Tasks, which the sample console leaves out, plus Search", () => {
    expect(pagesFor(preview).map((page) => page.title)).toEqual(["Home", "Search", "Agents", "Inbox", "Drive", "Databases", "Calendar", "Tasks", "Settings"]);
  });

  it("keeps every address inside the preview", () => {
    const databases = pagesFor(preview).find((page) => page.title === "Databases");
    expect(databases?.href(preview)).toBe("/preview/agentframe-app/databases");
  });
});
