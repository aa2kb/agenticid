import type { Surface } from "../support/teams-surfaces";
import { api, cli } from "../support/teams-world";
import type { Outcome, Person } from "../support/teams-world";
import { read } from "./teams-response";

type Subject = { team: string } | { agent: string };
type Grant = (who: Person, subject: Subject, role: "viewer" | "editor") => Promise<Outcome>;
type Revoke = (who: Person, subjectId: string) => Promise<Outcome>;

/** Manage a drive's grants over the same interface as the team scenario. */
export function driveGrants(surface: Surface, drive: string): { grant: Grant; revoke: Revoke } {
  const grant: Grant = (who, subject, role) => {
    const subjectType = "team" in subject ? "team" : "agent";
    const subjectId = "team" in subject ? subject.team : subject.agent;
    return surface.name === "api"
      ? api(who, "PUT", `/v1/drives/${drive}/grants`, { subjectType, subjectId, role })
      : cli(who, "drive", "grants", "set", drive, `--${subjectType}`, subjectId, "--role", role);
  };
  const revoke: Revoke = async (who, subjectId) => {
    const listed = await api(who, "GET", `/v1/drives/${drive}/grants`);
    const id =
      (listed.ok ? read.grants(listed) : []).find((entry) => entry.subject.id === subjectId)?.id ??
      "gr_none";
    return surface.name === "api"
      ? api(who, "DELETE", `/v1/drives/${drive}/grants/${id}`)
      : cli(who, "drive", "grants", "remove", drive, id);
  };

  return { grant, revoke };
}
