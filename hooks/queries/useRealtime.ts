"use client";

import { useQuery } from "@tanstack/react-query";

export function useRealtime() {
  return useQuery({
    queryKey: ["realtime-metrics"],
    queryFn: async () => {
      const res = await fetch("/api/realtime");
      if (!res.ok) throw new Error("Failed to load realtime metrics");
      const json = await res.json();
      return json.data;
    },
    staleTime: 1000 * 5, // 5s stale time for realtime
    refetchInterval: 5000, // Poll every 5s
  });
}
