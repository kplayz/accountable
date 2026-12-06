import type { ReactNode } from "react";
import { useSession } from "@/api/session";
import { SignInScreen } from "@/app/SignInScreen";

/**
 * Shows the app once signed in, and until then the sign-in screen at the same address, so signing
 * in shows the page that was asked for (2.8). While it reads a saved sign-in, only the page
 * background shows, so neither flashes up first.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const session = useSession();
  if (session.status === "reading") return null;
  if (session.status === "signed-in") return children;
  return <SignInScreen settings={session.status === "signed-out" ? session.settings : null} />;
}
