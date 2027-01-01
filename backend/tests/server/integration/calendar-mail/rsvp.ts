import { request, TEST_ORIGIN } from "../../../support/app";

/** Read a guest invitation or submit the supplied response to its public endpoint. */
export const rsvp = (token: string, response?: unknown): ReturnType<typeof request> =>
  response === undefined
    ? request(`/api/rsvp/${token}`)
    : request(`/api/rsvp/${token}`, {
        method: "POST",
        body: JSON.stringify({ response }),
        headers: { "content-type": "application/json", origin: TEST_ORIGIN },
      });
