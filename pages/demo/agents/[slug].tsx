import { AgentScreen } from "@/components/console/agent-screen";
import type { Props } from "./[slug].server";

export default function Page(props: Props) {
  return <AgentScreen {...props} />;
}
