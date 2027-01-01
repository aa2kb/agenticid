import type { Repository } from "@/lib/api/operations";

import { drawCard } from "../output/draw-card";

/** Describes a repository for a person. */
export function describeRepository(repository: Repository): string {
  const { name, id, description, owner, role, defaultBranch, url, cloneUrl } = repository;
  const about = description === "" ? "" : `\n${description}`;
  return drawCard({
    heading: `${name}  (${id})${about}`,
    fields: [
      ["Owner", owner.name],
      ["You", role],
      ["Branch", defaultBranch],
      ["Link", url],
      ["Clone", cloneUrl],
    ],
  });
}
