import { AgentProfileScreen } from "@/components/teams/agent-profile-screen";
import { PreviewFrame } from "@/components/agentframe-preview/preview-frame";
import { installSampleTeams } from "@/lib/teams/sample";
import type { Props } from "./[slug].server";

// The screen reads /api/agents/<slug>/…; in this preview those reads are answered by sample data in the browser.
installSampleTeams();

export default function Page(props: Props) {
  return (
    <PreviewFrame>
      <AgentProfileScreen {...props} />
    </PreviewFrame>
  );
}
