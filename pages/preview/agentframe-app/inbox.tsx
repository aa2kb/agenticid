import { InboxScreen } from "@/components/console/inbox-screen";
import { PreviewFrame } from "@/components/agentframe-preview/preview-frame";
import type { Props } from "./inbox.server";

export default function Page(props: Props) {
  return (
    <PreviewFrame>
      <InboxScreen {...props} />
    </PreviewFrame>
  );
}
