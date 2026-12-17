import { PreviewFrame } from "@/components/agentframe-preview/preview-frame";
import { CalendarScreen } from "@/components/planning/calendar-screen";
import { installSamplePlanning } from "@/lib/planning/sample";
import type { Props } from "./calendar.server";

// The screen reads its API; in this preview those reads are answered by sample data in the browser.
installSamplePlanning();

export default function Page(props: Props) {
  return (
    <PreviewFrame>
      <CalendarScreen {...props} />
    </PreviewFrame>
  );
}
