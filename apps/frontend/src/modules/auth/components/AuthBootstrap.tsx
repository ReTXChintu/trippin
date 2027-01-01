import { useEffect } from "react";
import { isAxiosError } from "axios";
import { useAuthStore } from "@/store/authStore";
import { getProfile } from "@/modules/auth/api/auth.api";

interface AuthBootstrapProps {
  children: React.ReactNode;
}

export function AuthBootstrap({ children }: AuthBootstrapProps) {
  const setUser = useAuthStore((s) => s.setUser);
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const setUnreachable = useAuthStore((s) => s.setUnreachable);

  useEffect(() => {
    let cancelled = false;

    getProfile()
      .then((user) => {
        if (!cancelled) setUser(user);
      })
      .catch((error) => {
        if (cancelled) return;
        const status = isAxiosError(error) ? error.response?.status : undefined;
        if (status && status < 500) clearAuth();
        else setUnreachable();
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <>{children}</>;
}
