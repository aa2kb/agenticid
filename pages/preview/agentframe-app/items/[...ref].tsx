import { PreviewFrame } from "@/components/agentframe-preview/preview-frame";
import { ItemPage } from "@/components/items/item-page";
import { installSampleItems } from "@/lib/items/sample";
import type { Props } from "./[...ref].server";

// The page reads /api/items; in this preview those calls are answered by sample data in the browser.
installSampleItems();

export default function Page(props: Props) {
  return (
    <PreviewFrame>
      <ItemPage {...props} />
    </PreviewFrame>
  );
}
