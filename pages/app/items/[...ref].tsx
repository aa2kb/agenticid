import { ItemPage } from "@/components/items/item-page";
import type { Props } from "./[...ref].server";

export default function Page(props: Props) {
  return <ItemPage {...props} />;
}
