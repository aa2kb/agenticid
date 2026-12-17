import { WebhooksScreen } from "@/components/console/webhooks-screen";
import { PreviewFrame } from "@/components/agentframe-preview/preview-frame";
import type { Props } from "./webhooks.server";

export default function Page(props: Props) {
  return (
    <PreviewFrame>
      <WebhooksScreen {...props} />
    </PreviewFrame>
  );
}
