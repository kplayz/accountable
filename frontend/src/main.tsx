import "@fontsource-variable/instrument-sans";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource-variable/jetbrains-mono";
import "./styles/index.css";

import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { queryClient } from "@/api/client";
import { router } from "@/app/router";
import { SessionGate } from "@/app/SessionGate";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { routerFlushSync } from "@/lib/flushSync";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <SessionGate>
          {/* flushSync lets a navigation show at once when asked to, as useStatusParam does. */}
          <RouterProvider router={router} flushSync={routerFlushSync} />
          <Toaster />
        </SessionGate>
      </TooltipProvider>
    </QueryClientProvider>
  </StrictMode>,
);
