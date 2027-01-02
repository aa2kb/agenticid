import { afterEach, describe, expect, it, vi } from "vitest";

import { waitUntilReady } from "./wait-until-ready.ts";

const READY = "http://127.0.0.1:1/ready";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("waitUntilReady", () => {
  it("asks again until the Worker answers", async () => {
    const ask = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error("refused"))
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(new Response("ok"));
    vi.stubGlobal("fetch", ask);
    await waitUntilReady(READY, { retries: 5, pauseMs: 0 });
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it("fails as a Worker failure when it never answers", async () => {
    const ask = vi.fn<typeof fetch>().mockRejectedValue(new Error("refused"));
    vi.stubGlobal("fetch", ask);
    await expect(waitUntilReady(READY, { retries: 2, pauseMs: 0 })).rejects.toHaveProperty(
      "isWorkerFailure",
      true,
    );
    expect(ask).toHaveBeenCalledTimes(3);
  });
});
