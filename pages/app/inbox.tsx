import { InboxScreen } from "@/components/console/inbox-screen";
import type { Props } from "./inbox.server";

export default function Page(props: Props) {
  return <InboxScreen {...props} />;
}
