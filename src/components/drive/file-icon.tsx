import type { DriveNode } from "@/lib/drive/types";
import { previewKind } from "@/lib/drive/format";
import { FileIcon as FileGlyph } from "@/components/icons";
import { FolderIcon } from "@/components/icons";
import { PhotoImageIcon as PictureIcon } from "@/components/icons";
import { SpeakerOnIcon as SpeakerIcon } from "@/components/icons";

/** The icon of a folder or file, by what it is. */
export function FileIcon({ node, className }: { node: Pick<DriveNode, "kind" | "contentType">; className?: string }) {
  if (node.kind === "folder") return <FolderIcon className={className} />;
  const kind = previewKind(node.contentType);
  if (kind === "image") return <PictureIcon className={className} />;
  if (kind === "audio") return <SpeakerIcon className={className} />;
  return <FileGlyph className={className} />;
}
