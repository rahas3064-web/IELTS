import type { ReactNode } from "react";
import { Navigate, useLocation, useSearchParams } from "react-router-dom";
import { FullPageSkeleton } from "@/components/features/bandora/panel/ui/states";
import { useAuth } from "@/src/auth/auth-provider";
import { loginHref, safeNext } from "@/src/lib/safe-next";

type RequireAuthProps = {
  children: ReactNode;
  /**
   * `complete` (default): /app/* needs a finished onboarding, else go to the wizard.
   * `incomplete`: the wizard itself; finished users are sent to /app.
   */
  onboarding?: "complete" | "incomplete";
  accountCompletion?: boolean;
};

export function RequireAuth({ children, onboarding = "complete", accountCompletion = false }: RequireAuthProps) {
  const { status, me, loggedOut, justOnboarded } = useAuth();
  const location = useLocation();
  if (status === "loading") return <FullPageSkeleton />;
  if (status !== "authed" || !me) {
    // `replaced` is rendered by AuthLayout before any guard runs.
    if (status === "replaced") return null;
    const here = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={loggedOut ? "/login" : loginHref(here)} replace />;
  }
  if (me.user.completionRequired) {
    return accountCompletion ? <>{children}</> : <Navigate to="/app/complete-registration" replace />;
  }
  if (accountCompletion) return <Navigate to={me.onboarding.completed ? "/app" : "/app/onboarding"} replace />;
  if (onboarding === "complete" && !me.onboarding.completed) return <Navigate to="/app/onboarding" replace />;
  // The password dialog lives on /app. Placement and the rest of the panel stay
  // closed until that password exists. Accounts that already have one are unchanged.
  if (me.onboarding.completed && me.user.hasPassword === false) {
    const atHome = location.pathname === "/app" || location.pathname === "/app/";
    if (!atHome) return <Navigate to="/app" replace />;
  }
  if (onboarding === "incomplete" && me.onboarding.completed) {
    // A finished mode goes to the intro. Skip has no mode, so it lands on /app.
    const intro = justOnboarded && me.profile?.placementMode;
    return <Navigate to={intro ? "/app/placement/intro" : "/app"} replace />;
  }
  return <>{children}</>;
}

/** /login for visitors only: a signed-in user goes on to `?next=` (or /app). */
export function GuestOnly({ children }: { children: ReactNode }) {
  const { status, me } = useAuth();
  const [params] = useSearchParams();
  if (status === "loading") return <FullPageSkeleton />;
  if (status === "authed") return <Navigate to={me?.user.completionRequired ? "/app/complete-registration" : safeNext(params.get("next"))} replace />;
  return <>{children}</>;
}
