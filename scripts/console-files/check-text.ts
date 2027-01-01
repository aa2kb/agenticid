import assert from "node:assert/strict";

const privateText =
  /sourceMappingURL|sourceURL\s*=|sourcesContent|(?:pk|sk)_(?:live|test)_[\w-]{10}|ia_live_[a-z0-9]{12}|agenticid\.cloud|BEGIN [A-Z ]*PRIVATE KEY|\/Users\/|\/home\/runner\//i;

const sampleSettings = {
  apiUrl: "http://127.0.0.1:5197",
  clerkPublishableKey: "",
  siteUrl: "",
  mailDomain: "",
} as const;

function checkPage(contents: string): void {
  assert.ok(!contents.includes("<!--"));
  assert.match(contents, /src="\/assets\/index-[\w-]+\.js"/);
}

/** Refuses source maps, private paths, deployment values and comments in a compiled file. */
export function checkText(name: string, contents: string): void {
  if (privateText.test(contents)) {
    throw new Error(`Source map, private path or deployment value in ${name}`);
  }
  if (name === "config.json") assert.deepEqual(JSON.parse(contents), sampleSettings);
  if (name === "index.html") checkPage(contents);
  if (name.endsWith(".css")) assert.ok(!contents.includes("/*"));
  if (name.endsWith(".js")) assert.doesNotMatch(contents, /^\s*\/\/|\/\*[!*]/m);
}
