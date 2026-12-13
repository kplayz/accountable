import { type ReactNode, useId } from "react";
import type { Dashboard } from "@/api/types";
import { previousMonth, winRate, winRateLine, wonThisMonthLine } from "@/lib/dashboard";
import { ShortMoney } from "@/components/Money";

/** One figure, with a line under it. */
function Tile({ label, value, sub }: { label: string; value: ReactNode; sub: string }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-panel bg-panel px-6 py-[22px]">
      <p id={id} className="text-[13px] font-medium text-ink-muted">
        {label}
      </p>
      <p className="num mt-2 mb-1 text-[30px] font-semibold tracking-[-0.03em]">{value}</p>
      <p className="text-[13px] text-ink-muted">{sub}</p>
    </section>
  );
}

/** The four figures at the top of the dashboard (3.7). */
export function Figures({ data }: { data: Dashboard }) {
  const thisMonth = data.months[data.months.length - 1]?.month ?? data.today.slice(0, 7);
  const rate = winRate(data.win_rate.won, data.win_rate.lost);
  return (
    <div className="grid grid-cols-2 gap-5 @4xl:grid-cols-4">
      <Tile
        label="Open pipeline"
        value={<ShortMoney value={data.open.value} />}
        sub={`${data.open.count} open ${data.open.count === 1 ? "deal" : "deals"}`}
      />
      <Tile
        label="Expected revenue"
        value={<ShortMoney value={data.expected} />}
        sub="Open deals weighted by probability"
      />
      <Tile
        label="Won this month"
        value={<ShortMoney value={data.won_this_month.value} />}
        sub={wonThisMonthLine(
          data.won_this_month.count,
          previousMonth(thisMonth),
          data.won_last_month.value,
        )}
      />
      <Tile
        label="Win rate"
        value={
          rate === null ? (
            <>
              <span aria-hidden="true">-</span>
              <span className="sr-only">None yet</span>
            </>
          ) : (
            `${rate}%`
          )
        }
        sub={winRateLine(data.win_rate.won, data.win_rate.lost)}
      />
    </div>
  );
}
