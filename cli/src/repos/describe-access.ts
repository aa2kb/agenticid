import type { RepositoryAccess } from "@/lib/api/operations";

/** Says who has which role on a repository. */
export function describeAccess({ id, subject, role }: RepositoryAccess): string {
  return `${subject.name} (${subject.type}) has ${role}: ${id}\n`;
}
