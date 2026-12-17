import { PolarAngleAxis, RadialBar, RadialBarChart } from "recharts";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { SidebarMenuAction } from "@/components/ui/sidebar";
import type { Usage } from "@/lib/databases/types";
import { usageSummary } from "./values";

const CONFIG = { used: { label: "Used", color: "var(--chart-1)" } } satisfies ChartConfig;
const FULL = { used: { label: "Used", color: "var(--destructive)" } } satisfies ChartConfig;

/**
 * One ring of storage use. An unmeasured database shows an empty, neutral ring (never a full or a zero one), and a
 * measurement that could not be renewed says so.
 */
export function CapacityRing({ usage, size = "sm" }: { usage: Usage; size?: "sm" | "lg" }) {
  const known = usage.state !== "unavailable" && usage.ratio !== null;
  const ratio = known ? Math.min(1, Math.max(0, usage.ratio ?? 0)) : 0;
  const full = ratio >= 0.9;
  return (
    <ChartContainer
      config={full ? FULL : CONFIG}
      className={`aspect-square shrink-0 ${size === "lg" ? "size-20" : "size-4"}`}
      initialDimension={{ width: size === "lg" ? 80 : 16, height: size === "lg" ? 80 : 16 }}
      aria-hidden="true"
    >
      <RadialBarChart accessibilityLayer={false} data={[{ name: "used", value: known ? Math.max(ratio * 100, ratio > 0 ? 4 : 0) : 0, fill: "var(--color-used)" }]} startAngle={90} endAngle={-270} innerRadius="62%" outerRadius="100%" margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
        <PolarAngleAxis type="number" domain={[0, 100]} tick={false} axisLine={false} />
        <RadialBar dataKey="value" background cornerRadius={4} isAnimationActive={false} />
      </RadialBarChart>
    </ChartContainer>
  );
}

/**
 * The ring as the sidebar shows it: a button that opens a tooltip with the numbers (hover, keyboard focus or a tap). A
 * click keeps the tooltip open, and the chart draws no focusable layer of its own, so a click lands on the button.
 */
export function CapacityAction({ name, usage }: { name: string; usage: Usage }) {
  const summary = usageSummary(usage);
  return (
    <Tooltip>
      <TooltipTrigger closeOnClick={false} render={<SidebarMenuAction aria-label={`Storage of ${name}: ${summary}`} />}>
        <CapacityRing usage={usage} />
        {usage.state === "stale" && <span className="sr-only">(last measurement)</span>}
      </TooltipTrigger>
      <TooltipContent side="right" className="max-w-64">
        <p className="font-medium">Database storage{usage.state === "stale" ? " (last measured)" : ""}</p>
        <p>{summary}</p>
      </TooltipContent>
    </Tooltip>
  );
}
