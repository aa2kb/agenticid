import { RepositoriesScreen } from "@/components/repositories/repositories-screen";
import type { Props } from "./[id].server";

/** A repository's permanent page: the same workspace context, with that repository open. */
export default function Page(props: Props) {
  return <RepositoriesScreen key={props.repo} console={props.console} repo={props.repo} />;
}
