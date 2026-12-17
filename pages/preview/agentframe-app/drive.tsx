import { PreviewFrame } from "@/components/agentframe-preview/preview-frame";
import { DriveScreen } from "@/components/drive/drive-screen";
import { installSampleDrive } from "@/lib/drive/sample";
import type { Props } from "./drive.server";

// The screen reads its API; in this preview those reads are answered by sample data in the browser.
installSampleDrive();

export default function Page(props: Props) {
  return (
    <PreviewFrame>
      <DriveScreen {...props} />
    </PreviewFrame>
  );
}
