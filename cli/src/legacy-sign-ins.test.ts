import { expect, it } from "vitest";

import { createTerminal } from "../tests/support/create-terminal";
import { legacySignIns } from "./legacy-sign-ins";

const signInsOf = async (text?: string): ReturnType<typeof legacySignIns> => {
  const files = text === undefined ? {} : { "/old.json": text };
  return legacySignIns({ ...createTerminal({ files }).io, legacyConfigFile: "/old.json" });
};

it("lists the saved keys with their server", async () => {
  const profiles = {
    default: { key: " ia_live_1 " },
    own: { key: "ia_live_2", apiUrl: "https://id.acme.test/" },
    empty: { key: "" },
    broken: null,
  };
  await expect(signInsOf(JSON.stringify({ profiles }))).resolves.toEqual([
    { name: "default", key: "ia_live_1", apiUrl: "https://app.agenticid.cloud" },
    { name: "own", key: "ia_live_2", apiUrl: "https://id.acme.test" },
  ]);
});

it.each([undefined, "", "not json", '{"profiles":[]}'])("finds none in %s", async (text) => {
  await expect(signInsOf(text)).resolves.toEqual([]);
});
