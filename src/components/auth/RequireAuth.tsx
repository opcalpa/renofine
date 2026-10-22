import { Navigate, useLocation } from "react-router-dom";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useGuestMode } from "@/hooks/useGuestMode";
import { PUBLIC_DEMO_PROJECT_ID } from "@/constants/publicDemo";
import { Loader2 } from "lucide-react";

interface RequireAuthProps {
  children: React.ReactNode;
  /** Allow guest users through (default: true for backwards compat) */
  allowGuest?: boolean;
}

/**
 * Route wrapper: redirects to /auth if user is not authenticated.
 * By default, guest users are allowed through — pass allowGuest={false}
 * to require a real login. The public demo project is always accessible.
 */
export function RequireAuth({ children, allowGuest = true }: RequireAuthProps) {
  const { user, loading } = useAuthSession();
  const { isGuest } = useGuestMode();
  const location = useLocation();

  // Public demo project is always accessible without auth
  if (location.pathname.includes(PUBLIC_DEMO_PROJECT_ID)) {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const isAuthenticated = !!user || (allowGuest && isGuest);

  if (!isAuthenticated) {
    // A link to a project (a shared drawing): sign-in says why it is asked, and brings them back to it (CW-F02/F03).
    if (location.pathname.startsWith("/projects/")) {
      const back = encodeURIComponent(location.pathname + location.search);
      return <Navigate to={`/auth?redirect=${back}&reason=link`} replace />;
    }
    // Anything else (a quote, an invoice from the example project): sign-in says why it is asked (blind review 22 okt:
    // "Skapa offert" in the demo landed on the login with no word of why).
    return <Navigate to="/auth?reason=account" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}
