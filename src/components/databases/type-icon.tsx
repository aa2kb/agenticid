import type { ComponentType } from "react";
import type { FieldType } from "@/lib/databases/fields";
import { GitBranchIcon as ArrowMixIcon } from "@/components/icons";
import { CalendarIcon as CalendarDotsIcon } from "@/components/icons";
import { CheckTickCircleIcon as CheckIcon } from "@/components/icons";
import { ChevronDownIcon as ChevronsUpDownIcon } from "@/components/icons";
import { GitBranchIcon as HierarchyIcon } from "@/components/icons";
import { PaperclipVerticalIcon as PaperClipIcon } from "@/components/icons";
import { SendPlaneHorizontalIcon as PaperPlaneIcon } from "@/components/icons";
import { PencilEditIcon as PencilIcon } from "@/components/icons";
import { RefreshIcon } from "@/components/icons";
import { SpeakerOnIcon as SpeakerIcon } from "@/components/icons";
import { SidebarMenuIcon as SquareBulletListIcon } from "@/components/icons";
import { UserIcon } from "@/components/icons";

const ICONS: Record<FieldType, ComponentType<{ className?: string }>> = {
  short_text: PencilIcon,
  long_text: SquareBulletListIcon,
  integer: ArrowMixIcon,
  decimal: ArrowMixIcon,
  email: PaperPlaneIcon,
  phone: SpeakerIcon,
  url: PaperClipIcon,
  date: CalendarDotsIcon,
  timestamp: RefreshIcon,
  checkbox: CheckIcon,
  single_select: ChevronsUpDownIcon,
  person: UserIcon,
  relation: HierarchyIcon,
};

/** A small decorative mark for a field's type; the type's name is always given in text beside it (tooltip, menu). */
export function TypeIcon({ type, className = "size-3.5" }: { type: FieldType; className?: string }) {
  const Icon = ICONS[type];
  return <Icon className={className} />;
}
