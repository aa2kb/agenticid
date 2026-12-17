import { SparkleAi01Icon } from "@/components/icons";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { PRODUCT_NAME } from "@/lib/brand";

/** The sidebar header's mark and two lines: which workspace, in which product. */
export function WorkspaceMark({ name }: { name: string }) {
  return (
    <>
      <Avatar>
        <AvatarFallback>
          <SparkleAi01Icon className="size-4" />
        </AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 flex-1 text-left leading-tight">
        <span className="truncate text-sm font-semibold">{name}</span>
        <span className="truncate text-xs text-muted-foreground">{PRODUCT_NAME}</span>
      </div>
    </>
  );
}
