import { PreviewFrame } from "@/components/agentframe-preview/preview-frame";
import { DatabasesScreen } from "@/components/databases/databases-screen";
import { installSampleDatabases } from "@/lib/databases/sample";
import type { Props } from "./databases.server";

// The screen reads /api/databases; in this preview those reads are answered by sample data in the browser.
installSampleDatabases();

export default function Page(props: Props) {
  return (
    <PreviewFrame>
      <DatabasesScreen {...props} />
    </PreviewFrame>
  );
}
