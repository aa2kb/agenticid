import { AgentProfileScreen } from "@/components/teams/agent-profile-screen";
import type { Props } from "./[slug].server";

export default function Page(props: Props) {
  return <AgentProfileScreen {...props} />;
}
