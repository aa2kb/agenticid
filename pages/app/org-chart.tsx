import { OrgChartScreen } from "@/components/console/org-chart-screen";
import type { Props } from "./org-chart.server";

export default function Page(props: Props) {
  return <OrgChartScreen {...props} />;
}
