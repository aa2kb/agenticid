import { HomeScreen } from "@/components/console/home-screen";
import { PreviewFrame } from "@/components/agentframe-preview/preview-frame";
import type { Props } from "./index.server";

export default function Page(props: Props) {
  return (
    <PreviewFrame>
      <HomeScreen {...props} />
    </PreviewFrame>
  );
}
