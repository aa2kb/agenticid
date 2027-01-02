import { describe, expect, it } from "vitest";

import { readServerUrl } from "./read-server-url.ts";

describe("readServerUrl", () => {
  it.each(["postgres://me@127.0.0.1:5432/postgres", "postgresql://me:pw@127.0.0.1/postgres"])(
    "accepts a PostgreSQL server on this machine: %s",
    (value) => {
      expect(readServerUrl(value).href).toBe(value);
    },
  );

  it.each([
    ["no value", undefined],
    ["an empty value", ""],
    ["something that is not an address", "postgres"],
    ["another server", "postgres://me@db.example.com/postgres"],
    ["a name for this machine", "postgres://me@localhost/postgres"],
    [
      "an option that could name another server",
      "postgres://me@127.0.0.1/postgres?host=db.example",
    ],
    ["a fragment", "postgres://me@127.0.0.1/postgres#db"],
    ["another protocol", "http://127.0.0.1/postgres"],
  ])("refuses %s", (_reason, value) => {
    expect(() => readServerUrl(value)).toThrow(
      "Set TEST_POSTGRES_URL to a disposable local PostgreSQL 18 server",
    );
  });
});
