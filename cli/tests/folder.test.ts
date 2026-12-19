import { expect, it } from "vitest";
import { run } from "../src/main";
import { harness, me } from "./support";

function terminal(file: string, env = {}) {
  const profiles = { billing: { key: "first" }, support: { key: "second" }, default: { key: "fallback" } };
  const h = harness({ files: { "/cfg/config.json": JSON.stringify({ profiles }) }, env, answers: { "GET /v1/me": { body: me } } });
  h.io.folderFile = async () => new TextEncoder().encode(file);
  return h;
}

it("uses the current folder then lets explicit selections override even an unreadable selector", async () => {
  const h = terminal('{"profile":"billing"}');
  expect(await run(["whoami"], h.io)).toBe(0);
  h.io.folderFile = async () => new TextEncoder().encode('{"profile":"support"}');
  expect(await run(["whoami"], h.io)).toBe(0);
  h.io.folderFile = async () => { throw Error(); };
  h.io.env.AGENTICID_PROFILE = "billing";
  await run(["whoami"], h.io);
  await run(["whoami","--profile","support"], h.io);
  h.io.env.AGENTICID_API_KEY = "explicit";
  await run(["whoami","--profile","support"], h.io);
  expect(h.seen.map(r => r.headers.authorization)).toEqual(["Bearer first","Bearer second","Bearer first","Bearer second","Bearer explicit"]);
});
it.each(["bad", "null", "{}", '{"profile":"missing"}','{"profile":"billing","key":"secret"}','{"profile":"billing","apiUrl":"https://example.org"}'])("fails closed for invalid selectors %s", async file => {
  const h = terminal(file);
  expect(await run(["whoami"], h.io)).not.toBe(0);
  expect(h.seen).toHaveLength(0);
  expect(h.err()).not.toContain("secret");
});
