import { Navigate } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { Loading } from "@/components/ui/kit";
import { LandingPage } from "@/modules/landing/components/LandingPage";

/** Public home: the landing page for visitors, straight to the dashboard when signed in. */
export function HomePage() {
  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);

  if (isLoading) {
    return <Loading minH="100dvh" />;
  }

  if (user) return <Navigate to="/dashboard" replace />;
  return <LandingPage />;
}
