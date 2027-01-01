import { ChakraProvider, useColorMode } from "@chakra-ui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useEffect, useState } from "react";
import { useLook } from "@/lib/look";
import theme from "@/lib/theme";
import { AuthBootstrap } from "@/modules/auth/components/AuthBootstrap";

interface AppProvidersProps {
  children: React.ReactNode;
}

/** Chakra's own light/dark follows the look, for the few pieces that ask it. */
function LookSync() {
  const dark = useLook((s) => s.look === "night");
  const { setColorMode } = useColorMode();
  useEffect(() => setColorMode(dark ? "dark" : "light"), [dark, setColorMode]);
  return null;
}

export function AppProviders({ children }: AppProvidersProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            refetchOnWindowFocus: false,
            // "Not there" and "not yours" don't change by asking again.
            retry: (times, error) => times < 2 && !(isAxiosError(error) && error.response && error.response.status < 500),
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ChakraProvider
        theme={theme}
        toastOptions={{
          defaultOptions: {
            position: "bottom",
          },
        }}
      >
        <LookSync />
        <AuthBootstrap>{children}</AuthBootstrap>
      </ChakraProvider>
    </QueryClientProvider>
  );
}
