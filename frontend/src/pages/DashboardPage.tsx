import { useDashboard } from "@/api/dashboard";
import { useToday } from "@/api/me";
import { PageHeader } from "@/components/PageHeader";
import { QueryStateWithToday } from "@/components/QueryState";
import { formatLongDay } from "@/lib/dates";
import { Figures } from "@/pages/dashboard/Figures";
import { FollowUps } from "@/pages/dashboard/FollowUps";
import { Funnel } from "@/pages/dashboard/Funnel";
import { RecentActivity } from "@/pages/dashboard/RecentActivity";
import { RevenueChart } from "@/pages/dashboard/RevenueChart";
import { WonChart } from "@/pages/dashboard/WonChart";

/** Today's date under the title, as the backend counts it (R24). */
function TodayLine() {
  const today = useToday();
  return (
    <p className="mt-0.5 font-serif text-[21px] text-ink-muted italic">
      {/* A no-break space holds the line's height until today is known. */}
      {today ? formatLongDay(today) : "\u00a0"}
    </p>
  );
}

/**
 * The landing page (2.3): today's date, the four figures, revenue won across the full width, then
 * three columns: the funnel above the bar chart, follow-ups, and recent activity.
 */
export function DashboardPage() {
  const dashboard = useDashboard();
  return (
    <>
      <PageHeader title="Dashboard" below={<TodayLine />} />
      <QueryStateWithToday query={dashboard} what="the dashboard">
        {(data, today) => (
          <div className="grid gap-5">
            <Figures data={data} />
            <RevenueChart months={data.months} />
            <div className="grid items-stretch gap-5 @4xl:grid-cols-3">
              <div className="grid content-start gap-5">
                <Funnel funnel={data.funnel} />
                <WonChart months={data.months} />
              </div>
              <FollowUps followUps={data.follow_ups} today={today} />
              <RecentActivity entries={data.recent} today={today} />
            </div>
          </div>
        )}
      </QueryStateWithToday>
    </>
  );
}
