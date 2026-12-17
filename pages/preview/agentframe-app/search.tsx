import { PreviewFrame } from "@/components/agentframe-preview/preview-frame";
import { SearchScreen } from "@/components/console/search-screen";
import { installSampleSearch } from "@/lib/search/sample";
import type { Props } from "./search.server";

// The screen reads /api/search; in this preview those reads are answered by sample data in the browser.
installSampleSearch();

export default function Page(props: Props) {
  return (
    <PreviewFrame>
      <SearchScreen {...props} />
    </PreviewFrame>
  );
}
