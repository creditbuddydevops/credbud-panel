"use client";

import React, { useState } from "react";
import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { Toaster, toast } from "sonner";

const lastToastAt = new Map<string, number>();

function warnOnce(message: string) {
  const now = Date.now();
  const prev = lastToastAt.get(message) || 0;
  if (now - prev < 15_000) return;
  lastToastAt.set(message, now);
  toast.warning(message, { duration: 5000 });
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({
          onError: (error, query) => {
            if (query.queryKey[0] === "current-user") return;
            const msg = error instanceof Error ? error.message : "Background refresh failed";
            if (/unauthorized|401/i.test(msg)) return;
            warnOnce(`Data refresh issue: ${msg}`);
          },
        }),
        defaultOptions: {
          queries: {
            staleTime: 1000 * 60 * 5, // 5 min cache for instant page switches
            gcTime: 1000 * 60 * 30, // 30 min garbage collection retention
            refetchOnWindowFocus: false,
            refetchOnMount: false,
            refetchOnReconnect: false,
            retry: 1,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <NextThemesProvider attribute="class" defaultTheme="dark" enableSystem={false}>
        {children}
        <Toaster position="bottom-right" theme="dark" richColors closeButton />
      </NextThemesProvider>
    </QueryClientProvider>
  );
}
