import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("explains the User-Agent a script needs to avoid Cloudflare error 1010 (issue 327)", () => {
  const guide = readFileSync("../docs/content/docs/setup/authentication.mdx", "utf8");
  const admin = guide.indexOf("## Read as an Admin");
  const start = guide.indexOf("## Call the API from your own code");
  expect(admin).toBeGreaterThan(-1);
  expect(start).toBeGreaterThan(admin);
  const section = guide.slice(start);
  expect(section.match(/^## /gm)).toHaveLength(1);
  expect(section).toContain("`error code: 1010` (403)");
  expect(section).toContain('"User-Agent": "billing-sync/1.0"');
  expect(section).toContain("os.environ['AGENTICID_API_KEY']");
  expect(section).not.toContain("ia_live_");

  const troubleshooting = readFileSync("../docs/content/docs/troubleshooting.mdx", "utf8");
  const keys = troubleshooting.slice(troubleshooting.indexOf("## Keys"), troubleshooting.indexOf("## Mail"));
  expect(keys).toContain("**`error code: 1010` (403, plain text) from a script.**");
  expect(keys).toContain("(/setup/authentication#call-the-api-from-your-own-code)");
});
