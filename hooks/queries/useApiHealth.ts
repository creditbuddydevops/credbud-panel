"use client";

import { useQuery } from "@tanstack/react-query";
import { useUiStore } from "@/store/useUiStore";

export function useApiHealth() {
  const { dateRange, autoRefreshInterval } = useUiStore();

  return useQuery({
    queryKey: ["api-health", dateRange],
    queryFn: async () => {
      const res = await fetch(`/api/api-health?range=${dateRange}`);
      if (!res.ok) throw new Error("Failed to load API health");
      const json = await res.json();
      return json.data;
    },
    staleTime: 1000 * 60,
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval * 1000 : false,
  });
}
