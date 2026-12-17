import { SettingsScreen } from "@/components/console/settings-screen";
import { PreviewFrame } from "@/components/agentframe-preview/preview-frame";
import type { Props } from "./settings.server";

export default function Page(props: Props) {
  return (
    <PreviewFrame>
      <SettingsScreen {...props} />
    </PreviewFrame>
  );
}
