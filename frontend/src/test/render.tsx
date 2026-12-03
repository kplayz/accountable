import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { queryClient } from "@/api/client";
import { routerFlushSync } from "@/lib/flushSync";

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

/** Renders inside the app's query client and a memory router, with the address shown for checks. */
export function renderApp(ui: ReactNode, { route = "/" }: { route?: string } = {}) {
  const router = createMemoryRouter(
    [
      {
        path: "*",
        element: (
          <>
            {ui}
            <Location />
          </>
        ),
      },
    ],
    { initialEntries: [route] },
  );
  return render(
    <QueryClientProvider client={queryClient}>
      {/* As in main.tsx. */}
      <RouterProvider router={router} flushSync={routerFlushSync} />
    </QueryClientProvider>,
  );
}

export const currentLocation = () => screen.getByTestId("location").textContent;
