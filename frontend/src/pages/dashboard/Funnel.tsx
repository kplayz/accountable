import { Funnel as RechartsFunnel, FunnelChart, Tooltip } from "recharts";
import type { Dashboard } from "@/api/types";
import { PanelHeader } from "@/components/Panel";
import { sharesOfPrevious } from "@/lib/dashboard";
import { ShortMoney } from "@/components/Money";
import { money } from "@/lib/money";
import { stageInfo } from "@/lib/stages";
import { ChartTooltipBox } from "./chart";

const WIDTH = 150;
const BAND = 42;
const GAP = 3;

type Row = { stage: string; name: string; value: number; count: number; color: string };

type BandProps = {
  x?: number;
  y?: number;
  upperWidth?: number;
  lowerWidth?: number;
  height?: number;
  payload?: Row;
};

/** One band of the funnel: a trapezoid from this stage's value to the next one's, 3px short. */
function Band({ x = 0, y = 0, upperWidth = 0, lowerWidth = 0, height = 0, payload }: BandProps) {
  const h = height - GAP;
  const inset = (upperWidth - lowerWidth) / 2;
  const points = [
    [x, y],
    [x + upperWidth, y],
    [x + upperWidth - inset, y + h],
    [x + inset, y + h],
  ]
    .map((p) => p.join(","))
    .join(" ");
  return <polygon points={points} fill={payload?.color} />;
}

const plural = (n: number) => `${n} ${n === 1 ? "deal" : "deals"}`;

/**
 * The value that reached each stage, New to Won (3.7), as a tapering funnel in the stage colors.
 * Beside each band: the stage, its share of the stage before, its value and its number of deals.
 * Every band has a text label, so color is never the only way to tell the stages apart.
 */
export function Funnel({ funnel }: { funnel: Dashboard["funnel"] }) {
  const rows: Row[] = funnel.map((f) => {
    const info = stageInfo(f.stage);
    return { stage: f.stage, name: info.name, value: f.value, count: f.count, color: info.color };
  });
  const shares = sharesOfPrevious(rows.map((r) => r.value));

  return (
    <section aria-labelledby="funnel-heading" className="rounded-panel bg-panel px-6 py-[22px]">
      <PanelHeader
        id="funnel-heading"
        title="Value reaching each stage"
        sub="Open deals and deals closed in the last 12 months"
      />
      <div className="flex gap-5">
        <div aria-hidden="true" className="shrink-0">
          <FunnelChart
            width={WIDTH}
            height={rows.length * (BAND + GAP)}
            margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
            accessibilityLayer={false}
          >
            <Tooltip
              cursor={false}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as Row | undefined;
                if (!active || !row) return null;
                return (
                  <ChartTooltipBox title={row.name}>
                    {money(row.value)} in {plural(row.count)}
                  </ChartTooltipBox>
                );
              }}
            />
            <RechartsFunnel
              data={rows}
              dataKey="value"
              nameKey="name"
              lastShapeType="rectangle"
              isAnimationActive={false}
              shape={(props: BandProps) => <Band {...props} />}
              activeShape={(props: BandProps) => <Band {...props} />}
            />
          </FunnelChart>
        </div>
        {/* Stacked, the panel is wide, so the list is held to keep each share by its stage. */}
        <ol
          className="max-w-56 min-w-0 flex-1 @4xl:max-w-none"
          aria-label="Value reaching each stage"
        >
          {rows.map((row, i) => (
            <li
              key={row.stage}
              className="flex flex-col justify-center"
              style={{ height: BAND + GAP }}
            >
              <p className="flex items-baseline justify-between gap-2 text-[13px] font-semibold">
                {row.name}
                {shares[i] !== null && (
                  <span
                    className="num text-small font-normal text-ink-muted"
                    title={`${shares[i]}% of the value at ${rows[i - 1].name}`}
                  >
                    {shares[i]}%
                  </span>
                )}
              </p>
              <p className="flex items-baseline gap-3">
                <ShortMoney value={row.value} className="text-[13px] font-semibold" />
                <span className="text-small text-ink-muted">{plural(row.count)}</span>
              </p>
            </li>
          ))}
        </ol>
      </div>
      <p className="mt-3.5 text-small text-ink-muted">
        Percentages show how much of the value at the stage before got this far.
      </p>
    </section>
  );
}
