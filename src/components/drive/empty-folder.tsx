import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { UploadUpIcon as CloudUploadIcon } from "@/components/icons";
import { FolderIcon } from "@/components/icons";

type Props = {
  /** The current agent may add files here (editor or owner of a ready drive). Nobody else is shown an upload. */
  canUpload: boolean;
  /** A narrow screen (a phone): nothing is dragged there, so the hint about dropping files is left out. */
  narrow: boolean;
  /** Opens the same file picker as New, Upload files. */
  onUpload: () => void;
};

/**
 * An empty folder, laid out as React Bits Pro Empty folder dropzone (src/components/blocks/empty-state-5 is the
 * installed reference): the drop area, the folder icon, a title, one line of help and a visible Upload files
 * button. It is built from the stock ReUI Empty parts so it keeps the app's look.
 */
export function EmptyFolder({ canUpload, narrow, onUpload }: Props) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FolderIcon />
        </EmptyMedia>
        <EmptyTitle>This folder is empty</EmptyTitle>
        {canUpload && (
          <EmptyDescription>
            {narrow ? "Add files from this device." : "Drag files anywhere in this area, or add them from your computer."} Up to 25 MB per file.
          </EmptyDescription>
        )}
      </EmptyHeader>
      {canUpload && (
        <EmptyContent>
          <Button onClick={onUpload}>
            <CloudUploadIcon className="size-4" />
            Upload files
          </Button>
        </EmptyContent>
      )}
    </Empty>
  );
}
