import { AgentsScreen } from "@/components/console/agents-screen";
import type { Props } from "./agents.server";

export default function Page(props: Props) {
  return <AgentsScreen {...props} />;
}
