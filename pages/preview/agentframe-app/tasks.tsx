import { PreviewFrame } from "@/components/agentframe-preview/preview-frame";
import { TasksScreen } from "@/components/planning/tasks-screen";
import { installSamplePlanning } from "@/lib/planning/sample";
import type { Props } from "./tasks.server";

// The screen reads its API; in this preview those reads are answered by sample data in the browser.
installSamplePlanning();

export default function Page(props: Props) {
  return (
    <PreviewFrame>
      <TasksScreen {...props} />
    </PreviewFrame>
  );
}
