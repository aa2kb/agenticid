/** The console's pages, for the sidebar and the search menu. Org chart and webhooks keep their routes, off the menu. */
import { GitBranchIcon as ArrowMixIcon } from "@/components/icons";
import { CalendarIcon as CalendarDotsIcon } from "@/components/icons";
import { DatabaseIcon } from "@/components/icons";
import { FolderIcon } from "@/components/icons";
import { Settings01Icon as GearIcon } from "@/components/icons";
import { HomeIcon } from "@/components/icons";
import { SearchIcon as MagnifierIcon } from "@/components/icons";
import { EnvelopeIcon as InboxIcon } from "@/components/icons";
import { UserCircleIcon as AddressBookIcon } from "@/components/icons";
import { SidebarMenuIcon as SquareBulletListIcon } from "@/components/icons";
import { agentsHref, calendarHref, databasesHref, driveHref, homeHref, inboxHref, repositoriesHref, searchHref, settingsHref, tasksHref, type ScreenHref } from "./links";
import type { Console } from "./types";

export type Section = "Home" | "Search" | "Agents" | "Org chart" | "Inbox" | "Drive" | "Databases" | "Repositories" | "Calendar" | "Tasks" | "Webhooks" | "Settings";

type Page = { title: Section; href: (console: Console) => ScreenHref; Icon: typeof HomeIcon; liveOnly?: true; inPreview?: true };

export const PAGES: readonly Page[] = [
  { title: "Home", href: homeHref, Icon: HomeIcon },
  // Search needs a real workspace (no sample page).
  { title: "Search", href: (console) => searchHref({}, console), Icon: MagnifierIcon, liveOnly: true, inPreview: true },
  { title: "Agents", href: agentsHref, Icon: AddressBookIcon },
  { title: "Inbox", href: inboxHref, Icon: InboxIcon },
  // Drive has no sample page (/demo/drive does not exist), so the sample console does not list it.
  { title: "Drive", href: (console) => driveHref(console), Icon: FolderIcon, liveOnly: true, inPreview: true },
  // Databases need a real workspace too: no sample page.
  { title: "Databases", href: (console) => databasesHref(console), Icon: DatabaseIcon, liveOnly: true, inPreview: true },
  { title: "Repositories", href: repositoriesHref, Icon: ArrowMixIcon, liveOnly: true },
  // Calendar and Tasks need a real workspace too: no sample pages.
  { title: "Calendar", href: (console) => calendarHref(console), Icon: CalendarDotsIcon, liveOnly: true, inPreview: true },
  { title: "Tasks", href: (console) => tasksHref(console), Icon: SquareBulletListIcon, liveOnly: true, inPreview: true },
  { title: "Settings", href: settingsHref, Icon: GearIcon },
];

/** The pages this console has: the sample console leaves out the ones that need a real workspace. */
export const pagesFor = (console: Console): readonly Page[] => PAGES.filter((page) => !page.liveOnly || console.mode === "live" || (page.inPreview && console.basePath === "/preview/agentframe-app"));
