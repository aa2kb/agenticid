import { TeamsScreen } from "@/components/teams/teams-screen";
import type { Props } from "./agents.server";

export default function Page({ creation, ...rest }: Props) {
  return <TeamsScreen {...rest} creation={creation} />;
}
