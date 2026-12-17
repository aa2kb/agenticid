import { PreviewFrame } from "@/components/agentframe-preview/preview-frame";
import { TeamsScreen } from "@/components/teams/teams-screen";
import { installSampleTeams } from "@/lib/teams/sample";
import type { Props } from "./agents.server";

// The screen reads /api/teams; in this preview those reads are answered by sample data in the browser.
installSampleTeams();

export default function Page({ creation, ...rest }: Props) {
  return (
    <PreviewFrame>
      <TeamsScreen {...rest} creation={creation} />
    </PreviewFrame>
  );
}
