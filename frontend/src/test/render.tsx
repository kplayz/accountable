import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { queryClient } from "@/api/client";
import { SESSION_KEY } from "@/api/session";
import { routes } from "@/app/router";
import { SessionGate } from "@/app/SessionGate";
import { routerFlushSync } from "@/lib/flushSync";

function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search}</output>;
}

/** The token component tests are signed in with. mockApi answers whatever token is sent. */
export const testToken = "test-token";

/** Signs the browser in as the local stand-in keeps it (3.12), as the app finds it on a reload. */
export function signInForTest() {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ token: testToken }));
}

/**
 * Renders inside the app's query client and a memory router, with the address shown for checks.
 * The browser is signed in, as it is whenever the app shows a page.
 */
export function renderApp(ui: ReactNode, { route = "/" }: { route?: string } = {}) {
  signInForTest();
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

/**
 * The whole app as main.tsx puts it together: the app's own routes behind SessionGate, at the
 * given address. Signed out unless the test signs in first.
 */
export function renderRoutes(address: string) {
  const router = createMemoryRouter(routes, { initialEntries: [address] });
  return render(
    <QueryClientProvider client={queryClient}>
      <SessionGate>
        <RouterProvider router={router} flushSync={routerFlushSync} />
      </SessionGate>
    </QueryClientProvider>,
  );
}

export const currentLocation = () => screen.getByTestId("location").textContent;
