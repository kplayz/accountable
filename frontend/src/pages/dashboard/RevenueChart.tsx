import { Area, AreaChart, CartesianGrid, LabelList, Tooltip, XAxis, YAxis } from "recharts";
import type { Dashboard } from "@/api/types";
import { PanelHeader } from "@/components/Panel";
import { bestIndex, monthShort, monthWithYear } from "@/lib/dashboard";
import { money, moneyShort } from "@/lib/money";
import { axisTick, CHART, ChartTooltipBox, numberTick } from "./chart";

type Point = { month: string; label: string; revenue: number };

/**
 * Revenue won per month over the last 12 months: a 2px Sea Green line over a flat, light wash.
 * Only the best month and the current month ("So far") have labels and points; the rest show
 * their point and full amount on hover.
 */
export function RevenueChart({ months }: { months: Dashboard["months"] }) {
  const data: Point[] = months.map((m) => ({
    month: m.month,
    label: monthShort(m.month),
    revenue: m.revenue,
  }));
  const current = data.length - 1;
  const best = bestIndex(data.map((d) => d.revenue));
  const total = data.reduce((sum, d) => sum + d.revenue, 0);
  const noted = (i: number) => i === current || i === best;

  return (
    <section aria-labelledby="revenue-heading" className="rounded-panel bg-panel px-6 py-[22px]">
      <PanelHeader
        id="revenue-heading"
        title="Revenue won by month"
        sub="Last 12 months, by close date"
      >
        <p className="text-right text-[13px] text-ink-muted">
          <span className="num block text-[18px] font-semibold text-ink">{money(total)}</span>
          won in 12 months
        </p>
      </PanelHeader>
      <AreaChart
        responsive
        style={{ width: "100%", height: 260 }}
        data={data}
        margin={{ top: 44, right: 80, bottom: 0, left: 0 }}
        title="Revenue won by month"
      >
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis
          dataKey="label"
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
          tickFormatter={(v: number) => moneyShort(v)}
          tickMargin={12}
          width={64}
          tickCount={5}
        />
        <Tooltip
          cursor={{ stroke: CHART.grid }}
          content={({ active, payload }) => {
            const point = payload?.[0]?.payload as Point | undefined;
            if (!active || !point) return null;
            return (
              <ChartTooltipBox title={monthWithYear(point.month)}>
                {money(point.revenue)} won
              </ChartTooltipBox>
            );
          }}
        />
        <Area
          type="linear"
          dataKey="revenue"
          stroke={CHART.sea}
          strokeWidth={2}
          fill={CHART.sea}
          fillOpacity={0.1}
          isAnimationActive={false}
          dot={({ cx, cy, index }) =>
            noted(index) ? (
              <circle
                key={index}
                cx={cx}
                cy={cy}
                r={4.5}
                fill={CHART.sea}
                stroke={CHART.panel}
                strokeWidth={2}
              />
            ) : (
              <g key={index} />
            )
          }
          activeDot={{ r: 4.5, fill: CHART.sea, stroke: CHART.panel, strokeWidth: 2 }}
        >
          <LabelList
            dataKey="revenue"
            content={({ x, y, index }) => {
              if (typeof index !== "number" || !noted(index)) return null;
              const px = Number(x);
              const py = Number(y);
              const value = moneyShort(data[index].revenue);
              if (index === current) {
                return (
                  <g>
                    <text
                      x={px + 12}
                      y={py - 1}
                      className="num"
                      fontSize={13}
                      fontWeight={600}
                      fill={CHART.ink}
                    >
                      {value}
                    </text>
                    <text x={px + 12} y={py + 15} fontSize={12} fill={CHART.muted}>
                      So far
                    </text>
                  </g>
                );
              }
              return (
                <g>
                  <text
                    x={px}
                    y={py - 28}
                    textAnchor="middle"
                    className="num"
                    fontSize={13}
                    fontWeight={600}
                    fill={CHART.ink}
                  >
                    {value}
                  </text>
                  <text x={px} y={py - 13} textAnchor="middle" fontSize={12} fill={CHART.muted}>
                    Best month
                  </text>
                </g>
              );
            }}
          />
        </Area>
      </AreaChart>
    </section>
  );
}
