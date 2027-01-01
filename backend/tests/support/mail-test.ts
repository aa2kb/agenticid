import { onTestFinished } from "vitest";
import { createEmailTestHarness } from "void/email/testing";

/** The mail a test sent, as Void's test harness keeps it. */
export type Outbox = ReturnType<typeof createEmailTestHarness>;

/** A fixture for tests that send mail: `base.extend("outbox", { auto: true }, openOutbox)` gives each its own. */
export function openOutbox(): Outbox {
  const outbox = createEmailTestHarness();
  onTestFinished(() => {
    outbox.dispose();
  });
  return outbox;
}
