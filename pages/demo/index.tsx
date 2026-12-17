import { HomeScreen } from "@/components/console/home-screen";
import type { Props } from "./index.server";

export default function Page(props: Props) {
  return <HomeScreen {...props} />;
}
