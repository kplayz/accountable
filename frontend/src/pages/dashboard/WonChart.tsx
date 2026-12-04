import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Rectangle,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Dashboard } from "@/api/types";
import { PanelHeader } from "@/components/Panel";
import { bestIndex, monthName, monthShort, monthWithYear } from "@/lib/dashboard";
import { axisTick, CHART, ChartTooltipBox, numberTick } from "./chart";

type Point = { month: string; initial: string; deals: number };

/**
 * Deals won per month: Sea Green bars with 4px rounded tops. The current month is lighter because
 * it isn't over, and only the best and current months show their numbers.
 */
export function WonChart({ months }: { months: Dashboard["months"] }) {
  const data: Point[] = months.map((m) => ({
    month: m.month,
    initial: monthShort(m.month).charAt(0),
    deals: m.deals,
  }));
  const current = data.length - 1;
  const best = bestIndex(data.map((d) => d.deals));
  const currentName = data.length > 0 ? monthName(data[current].month) : "This month";

  return (
    <section aria-labelledby="won-heading" className="rounded-panel bg-panel px-6 py-[22px]">
      <PanelHeader
        id="won-heading"
        title="Deals won by month"
        sub={`${currentName} so far is lighter`}
      />
      <BarChart
        responsive
        style={{ width: "100%", height: 190 }}
        data={data}
        margin={{ top: 24, right: 0, bottom: 0, left: 0 }}
        // A fifth of each month's slot on each side: bars take 60% of it, as in the mockup.
        barCategoryGap="20%"
        title="Deals won by month"
      >
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis
          dataKey="initial"
          axisLine={false}
          tickLine={false}
          tick={axisTick}
          tickMargin={10}
          interval={0}
        />
        <YAxis
          axisLine={false}
          tickLine={false}
          tick={numberTick}
          allowDecimals={false}
          tickMargin={12}
          width={32}
        />
        <Tooltip
          cursor={{ fill: CHART.page }}
          content={({ active, payload }) => {
            const point = payload?.[0]?.payload as Point | undefined;
            if (!active || !point) return null;
            return (
              <ChartTooltipBox title={monthWithYear(point.month)}>
                {point.deals} {point.deals === 1 ? "deal" : "deals"} won
              </ChartTooltipBox>
            );
          }}
        />
        <Bar
          dataKey="deals"
          maxBarSize={16}
          isAnimationActive={false}
          shape={(props) => (
            <Rectangle
              {...props}
              radius={[4, 4, 0, 0]}
              fill={CHART.sea}
              fillOpacity={props.index === current ? 0.5 : 1}
            />
          )}
        >
          <LabelList
            dataKey="deals"
            content={({ x, y, width, index }) => {
              if (
                typeof index !== "number" ||
                (index !== current && index !== best) ||
                data[index].deals === 0
              )
                return null;
              return (
                <text
                  x={Number(x) + Number(width) / 2}
                  y={Number(y) - 9}
                  textAnchor="middle"
                  className="num"
                  fontSize={12}
                  fontWeight={600}
                  fill={CHART.ink}
                >
                  {data[index].deals}
                </text>
              );
            }}
          />
        </Bar>
      </BarChart>
    </section>
  );
}
