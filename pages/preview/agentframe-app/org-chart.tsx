import { OrgChartScreen } from "@/components/console/org-chart-screen";
import { PreviewFrame } from "@/components/agentframe-preview/preview-frame";
import type { Props } from "./org-chart.server";

export default function Page(props: Props) {
  return (
    <PreviewFrame>
      <OrgChartScreen {...props} />
    </PreviewFrame>
  );
}
