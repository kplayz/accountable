import { useDashboard } from "@/api/dashboard";
import { PageHeader } from "@/components/PageHeader";
import { QueryState } from "@/components/QueryState";
import { formatLongDay, todayISO } from "@/lib/dates";
import { Figures } from "@/pages/dashboard/Figures";
import { FollowUps } from "@/pages/dashboard/FollowUps";
import { Funnel } from "@/pages/dashboard/Funnel";
import { RecentActivity } from "@/pages/dashboard/RecentActivity";
import { RevenueChart } from "@/pages/dashboard/RevenueChart";
import { WonChart } from "@/pages/dashboard/WonChart";

/**
 * The landing page (2.3): today's date, the four figures, revenue won across the full width, then
 * three columns: the funnel above the bar chart, follow-ups, and recent activity.
 */
export function DashboardPage() {
  const dashboard = useDashboard();
  const today = todayISO();
  return (
    <>
      <PageHeader
        title="Dashboard"
        below={
          <p className="mt-0.5 font-serif text-[21px] text-ink-muted italic">
            {formatLongDay(today)}
          </p>
        }
      />
      <QueryState query={dashboard} what="the dashboard">
        {(data) => (
          <div className="grid gap-5">
            <Figures data={data} />
            <RevenueChart months={data.months} />
            <div className="grid grid-cols-3 items-stretch gap-5">
              <div className="grid content-start gap-5">
                <Funnel funnel={data.funnel} />
                <WonChart months={data.months} />
              </div>
              <FollowUps followUps={data.follow_ups} today={today} />
              <RecentActivity entries={data.recent} today={today} />
            </div>
          </div>
        )}
      </QueryState>
    </>
  );
}
