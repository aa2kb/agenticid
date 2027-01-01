import type { Subject } from "./access";
import type { AgentRef } from "./agent-ref";

/** The agent a list of events or tasks is about, as an answer shows it. */
export const subjectRef = ({ id, slug, name }: Subject): AgentRef => ({ id, slug, name });
