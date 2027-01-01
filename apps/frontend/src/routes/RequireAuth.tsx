import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuthStore } from "@/store/authStore";
import { Btn, Loading, Nothing } from "@/components/ui/kit";

export function RequireAuth() {
  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const unreachable = useAuthStore((s) => s.unreachable);
  const location = useLocation();

  if (isLoading) {
    return <Loading minH="100dvh" />;
  }

  if (unreachable) {
    return (
      <Nothing icon="wifioff" title="Couldn’t reach Trippin" minH="100dvh" justify="center" action={<Btn onClick={() => window.location.reload()}>Try again</Btn>}>
        Check your connection, and try once more.
      </Nothing>
    );
  }

  if (!user) {
    const callbackUrl = encodeURIComponent(location.pathname);
    return <Navigate to={`/login?callbackUrl=${callbackUrl}`} replace />;
  }

  return <Outlet />;
}
