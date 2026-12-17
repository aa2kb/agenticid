import { SearchScreen } from "@/components/console/search-screen";
import type { Props } from "./search.server";

export default function Page(props: Props) {
  return <SearchScreen {...props} />;
}
