import { useEffect, useRef, useState } from "react";
import { Outlet } from "react-router";
import { Sidebar } from "@/app/Sidebar";
import { TopBar } from "@/app/TopBar";
import { useConversation } from "@/copilot/conversation";
import { CopilotPanel } from "@/copilot/CopilotPanel";

/** How far from the right messages sit while the panel is open: its width and the space round it. */
const TOAST_RIGHT_BESIDE_PANEL = "400px";
/** The top bar's height, which stays on screen while the panel is open. */
const TOP_BAR_HEIGHT = "64px";

/**
 * The 224px sidebar, the top bar, and the page with 32px padding. The Copilot panel sits beside
 * the page, which lays itself out in the width that's left.
 */
export function Layout() {
  const [copilotOpen, setCopilotOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const copilot = useConversation();

  // Messages are drawn outside the app, so they're told where to go through the root element.
  // It also keeps what's scrolled into view, such as a focused link, clear of the top bar.
  useEffect(() => {
    if (!copilotOpen) return;
    const root = document.documentElement;
    root.style.setProperty("--toast-right", TOAST_RIGHT_BESIDE_PANEL);
    root.style.scrollPaddingTop = TOP_BAR_HEIGHT;
    return () => {
      root.style.removeProperty("--toast-right");
      root.style.scrollPaddingTop = "";
    };
  }, [copilotOpen]);

  const close = () => {
    setCopilotOpen(false);
    button.current?.focus();
  };

  return (
    <div className="grid min-h-screen grid-cols-[224px_minmax(0,1fr)]">
      <Sidebar />
      <div className="flex min-w-0 flex-col">
        <TopBar
          buttonRef={button}
          copilotOpen={copilotOpen}
          onCopilot={() => (copilotOpen ? close() : setCopilotOpen(true))}
        />
        <div className="flex flex-1 items-start">
          <main className="@container min-w-0 flex-1 px-8 pt-8 pb-10">
            <Outlet />
          </main>
          {copilotOpen && <CopilotPanel {...copilot} onClose={close} />}
        </div>
      </div>
    </div>
  );
}
