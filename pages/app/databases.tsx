import { DatabasesScreen } from "@/components/databases/databases-screen";
import type { Props } from "./databases.server";

export default function Page(props: Props) {
  return <DatabasesScreen {...props} />;
}
