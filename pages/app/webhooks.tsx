import { WebhooksScreen } from "@/components/console/webhooks-screen";
import type { Props } from "./webhooks.server";

export default function Page(props: Props) {
  return <WebhooksScreen {...props} />;
}
