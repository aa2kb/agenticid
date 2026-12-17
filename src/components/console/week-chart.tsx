import { Area, AreaChart } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";

const CONFIG = { count: { label: "Messages", color: "var(--chart-1)" } } satisfies ChartConfig;

/** Messages per day as a small area. Hidden from screen readers: the words beside it say the same. */
export function WeekChart({ days }: { days: number[] }) {
  return (
    <ChartContainer config={CONFIG} className="aspect-auto h-14 w-full" initialDimension={{ width: 240, height: 56 }} aria-hidden="true">
      <AreaChart data={days.map((count, day) => ({ day, count }))} accessibilityLayer={false} margin={{ top: 4, bottom: 0, left: 0, right: 0 }}>
        <Area dataKey="count" type="monotone" stroke="var(--color-count)" fill="var(--color-count)" fillOpacity={0.2} isAnimationActive={false} />
      </AreaChart>
    </ChartContainer>
  );
}
