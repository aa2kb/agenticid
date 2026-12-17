import { SettingsScreen } from "@/components/console/settings-screen";
import type { Props } from "./settings.server";

export default function Page(props: Props) {
  return <SettingsScreen {...props} />;
}
