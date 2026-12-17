import { DriveScreen } from "@/components/drive/drive-screen";
import type { Props } from "./drive.server";

export default function Page(props: Props) {
  return <DriveScreen {...props} />;
}
