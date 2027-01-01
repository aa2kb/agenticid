import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { chooseAnswer } from "./choose-answer.ts";
import type { Settings } from "./settings.ts";
import type { Visit } from "./visit.ts";

const live: Settings = {
  api: new URL("https://api.example/"),
  isSample: false,
  origin: new URL("http://127.0.0.1:4180"),
  port: 4180,
  root: "frontend",
};
const sample: Settings = { ...live, isSample: true };
const visit = (path: string, more: Partial<Visit> = {}): Visit => ({
  host: "127.0.0.1:4180",
  isPageData: false,
  isRead: true,
  origin: undefined,
  path,
  url: path,
  ...more,
});
const refused = { kind: "refuse", status: 403 };
const missing = { kind: "refuse", status: 404 };
const forward = { kind: "forward" };

await describe("the local console server", async () => {
  await it("answers only its own address", () => {
    assert.deepEqual(chooseAnswer(visit("/", { host: "evil.example" }), live), refused);
    assert.deepEqual(chooseAnswer(visit("//evil.example"), live), refused);
  });

  await it("serves screens and compiled files, and nothing else from the disk", () => {
    const page = { kind: "file", name: "index.html" };
    assert.deepEqual(chooseAnswer(visit("/"), live), page);
    assert.deepEqual(chooseAnswer(visit("/drive/abc"), live), page);
    assert.deepEqual(chooseAnswer(visit("/config.json"), live), {
      kind: "file",
      name: "config.json",
    });
    for (const path of ["/app", "/README.md", "/assets/../config.json", "/drives"]) {
      assert.deepEqual(chooseAnswer(visit(path), live), missing, path);
    }
  });

  await it("passes the API and page data on, but no change from another site", () => {
    assert.deepEqual(chooseAnswer(visit("/api/me"), live), forward);
    assert.deepEqual(chooseAnswer(visit("/inbox", { isPageData: true }), live), forward);
    const change = { isRead: false, origin: live.origin.origin };
    assert.deepEqual(chooseAnswer(visit("/api/keys", change), live), forward);
    for (const origin of [undefined, "https://evil.example"]) {
      assert.deepEqual(chooseAnswer(visit("/api/keys", { isRead: false, origin }), live), refused);
    }
  });

  await it("reaches only the health check and the demo in sample mode", () => {
    assert.deepEqual(chooseAnswer(visit("/api/health"), sample), forward);
    assert.deepEqual(chooseAnswer(visit("/demo/acme", { isPageData: true }), sample), forward);
    assert.deepEqual(chooseAnswer(visit("/api/me"), sample), refused);
  });
});
