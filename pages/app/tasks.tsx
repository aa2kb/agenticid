import { TasksScreen } from "@/components/planning/tasks-screen";
import type { Props } from "./tasks.server";

export default function Page(props: Props) {
  return <TasksScreen {...props} />;
}
