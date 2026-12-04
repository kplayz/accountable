import { Briefcase, Building2, KanbanSquare, LayoutDashboard, Users } from "lucide-react";
import { NavLink } from "react-router";
import { ThemeToggle } from "@/app/ThemeToggle";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/organizations", label: "Organizations", icon: Building2, end: false },
  { to: "/contacts", label: "Contacts", icon: Users, end: false },
  { to: "/deals", label: "Deals", icon: Briefcase, end: false },
  { to: "/pipeline", label: "Pipeline", icon: KanbanSquare, end: false },
];

/**
 * Midnight sidebar, in both modes, with the wordmark and the five sections. The active one sits on
 * a Sea Green pill. The dark mode switch is pinned to the bottom.
 */
export function Sidebar() {
  return (
    <aside className="sticky top-0 flex h-screen flex-col bg-midnight px-4 pt-7 pb-6 text-mist">
      <p className="px-3 pb-7 text-[20px] font-semibold tracking-[-0.015em] text-white">
        Accountable
      </p>
      <nav aria-label="Sections" className="grid gap-1">
        {SECTIONS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                "flex h-10 items-center gap-3 rounded-control px-3 font-medium transition-colors focus-visible:outline-sea",
                isActive
                  ? "bg-sea font-semibold text-midnight"
                  : "hover:bg-white/8 hover:text-white",
              )
            }
          >
            <Icon aria-hidden className="size-[18px] shrink-0" strokeWidth={1.75} />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto">
        <ThemeToggle />
      </div>
    </aside>
  );
}
