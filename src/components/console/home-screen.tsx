import { useRouter } from "@void/react";
import { agentHref } from "@/lib/console/links";
import type { Console, HomeData } from "@/lib/console/types";
import { ConsoleShell } from "./console-shell";
import { HomeLists } from "./home-lists";
import { HomeStatsGrid } from "./home-stats";
import { NewAgent } from "./new-agent";

/** The workspace at a glance. An empty workspace gets zeros and one way to start. */
export function HomeScreen({ console, home }: { console: Console; home: HomeData }) {
  const router = useRouter();
  const empty = home.agentCount === 0;
  return (
    <ConsoleShell console={console} section="Home">
      <HomeStatsGrid home={home} />
      {empty ? (
        home.creation && (
          <div className="flex justify-center">
            <NewAgent creation={home.creation} label="Add your first agent" afterAdd={(agent) => router.visit(agentHref(console, agent.slug))} />
          </div>
        )
      ) : (
        <HomeLists console={console} home={home} />
      )}
    </ConsoleShell>
  );
}
