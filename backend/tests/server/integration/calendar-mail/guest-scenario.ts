import type { Outbox } from "../../../support/mail-test";
import type { PlanningSurface } from "../../../support/planning-surfaces";
import { api, seedWorld } from "../../../support/teams-world";
import type { Outcome, World } from "../../../support/teams-world";
import { event } from "../planning/standup";
import { linkOf } from "./invitation-link";
import { readEvent } from "./read-event";
import { required } from "./required";

type Guest = Pick<PlanningSurface, "name" | "guestView" | "guestAnswer">;

type RecordStep = [string, boolean, string | null, unknown];
type Trace = { trace: RecordStep[]; mail: string[] };
type Step = (name: string, outcome: Promise<Outcome>) => Promise<void>;

function linkFor(outbox: Outbox, to: string): string {
  const index = outbox.messages.findIndex((message) => required(message.to[0]).email === to);
  return `https://app.agenticid.cloud/rsvp/${linkOf(outbox, index)}`;
}

async function createEvents(world: World): Promise<{ primary: string; otherId: string }> {
  const made = await api(
    world.ann,
    "POST",
    "/v1/calendar/events",
    event({
      location: "Room 2",
      notes: "Bring the plan",
      guests: ["guest@example.com", "kept@example.com"],
    }),
  );
  const other = await api(
    world.ann,
    "POST",
    "/v1/calendar/events",
    event({ title: "Another event", guests: ["lone@example.com"] }),
  );
  return { primary: readEvent(made.data).id, otherId: readEvent(other.data).id };
}

async function checkGuestLink(guest: Guest, step: Step, link: string): Promise<void> {
  await step("view", guest.guestView(link));
  await step("answer tentative", guest.guestAnswer(link, "tentative"));
  await step("answer accepted", guest.guestAnswer(link, "accepted"));
  await step("answer declined", guest.guestAnswer(link, "declined"));
  await step("view after answering", guest.guestView(link));
  await step("denied: not an answer", guest.guestAnswer(link, "maybe"));
  await step(
    "denied: unknown link",
    guest.guestView(`https://app.agenticid.cloud/rsvp/${"Z".repeat(32)}`),
  );
  await step("denied: malformed link", guest.guestView("https://app.agenticid.cloud/rsvp/short"));
}

/** Replay each anonymous guest action and preserve the complete response for comparison. */
export async function guestScenario(outbox: Outbox, guest: Guest): Promise<Trace> {
  const world = await seedWorld();
  const trace: RecordStep[] = [];
  const step: Step = async (name, pending): Promise<void> => {
    const result = await pending;
    trace.push([name, result.ok, result.code, result.data]);
  };
  const { primary, otherId } = await createEvents(world);
  // The link is read from the captured email, as the guest would.
  const link = linkFor(outbox, "guest@example.com");
  await checkGuestLink(guest, step, link);
  // Each link opens only its own guest and event.
  await step("the other event's link", guest.guestView(linkFor(outbox, "lone@example.com")));
  await step("the other guest's link", guest.guestView(linkFor(outbox, "kept@example.com")));
  // Revoked: the organizer removes the guest. Deleted: the organizer deletes the event.
  await api(world.ann, "PATCH", `/v1/calendar/events/${primary}`, {
    guests: ["kept@example.com"],
  });
  await step("denied: removed guest", guest.guestView(link));
  await step("denied: answer after removal", guest.guestAnswer(link, "accepted"));
  await api(world.ann, "DELETE", `/v1/calendar/events/${otherId}`);
  await step("denied: deleted event", guest.guestView(linkFor(outbox, "lone@example.com")));
  await api(world.ann, "DELETE", `/v1/calendar/events/${primary}`);
  await step(
    "denied: deleted event, answer",
    guest.guestAnswer(linkFor(outbox, "kept@example.com"), "accepted"),
  );
  return {
    trace,
    mail: outbox.messages.map((m) => `${required(m.to[0]).email} | ${m.subject}`).toSorted(),
  };
}
