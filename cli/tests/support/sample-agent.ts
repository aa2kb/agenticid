import type { Answers } from "./create-fake-api";

/** The key the tests sign in with. */
export const KEY = "ia_live_testkey";

/** The environment of a terminal that is signed in with that key. */
export const signedIn = { AGENTICID_API_KEY: KEY };

/** One agent as the API describes it. */
export const agent = {
  id: "ag_1",
  slug: "ada",
  displayName: "Ada",
  title: "Accountant",
  team: "Finance",
  managerId: null,
  status: "active",
  address: "ada.acme@mail.agenticid.cloud",
  createdAt: "2026-12-09T10:00:00.000Z",
  manager: false,
};

/** The answer that says who a key belongs to. */
export const me = { agent, scopes: ["mail:self"] };

/** An API that knows the agent and nothing else. */
export const meAnswers: Answers = { "GET /v1/me": { body: me } };
