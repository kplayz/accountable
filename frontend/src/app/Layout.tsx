import { Outlet } from "react-router";
import { Sidebar } from "@/app/Sidebar";

/** The 224px sidebar and the main area with 32px padding. */
export function Layout() {
  return (
    <div className="grid min-h-screen grid-cols-[224px_minmax(0,1fr)]">
      <Sidebar />
      <main className="min-w-0 px-8 pt-8 pb-10">
        <Outlet />
      </main>
    </div>
  );
}
