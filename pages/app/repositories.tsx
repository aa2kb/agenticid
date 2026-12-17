import { RepositoriesScreen } from "@/components/repositories/repositories-screen";
import type { Props } from "./repositories.server";

export default function Page(props: Props) {
  return <RepositoriesScreen console={props.console} repo={null} />;
}
