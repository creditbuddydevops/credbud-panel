"use client";

import { useQuery } from "@tanstack/react-query";
import { useUiStore } from "@/store/useUiStore";

export function useOverviewStats() {
  const { dateRange, autoRefreshInterval } = useUiStore();

  return useQuery({
    queryKey: ["overview-stats", dateRange],
    queryFn: async () => {
      const res = await fetch(`/api/stats/overview?range=${dateRange}`);
      if (!res.ok) throw new Error("Failed to load overview stats");
      const json = await res.json();
      return json.data;
    },
    staleTime: 1000 * 60 * 2, // 2 min cache
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval * 1000 : false,
  });
}
