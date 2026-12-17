import { CalendarScreen } from "@/components/planning/calendar-screen";
import type { Props } from "./calendar.server";

export default function Page(props: Props) {
  return <CalendarScreen {...props} />;
}
