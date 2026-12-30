"use client";

import { useQuery } from "@tanstack/react-query";
import { useUiStore } from "@/store/useUiStore";

export interface UseLogsParams {
  level?: string;
  tag?: string;
  userId?: string;
  appVersion?: string;
  device?: string;
  text?: string;
  limit?: number;
}

export function useLogs(params: UseLogsParams) {
  const { autoRefreshInterval } = useUiStore();

  return useQuery({
    queryKey: ["logs", params],
    queryFn: async () => {
      const search = new URLSearchParams();
      if (params.level) search.set("level", params.level);
      if (params.tag) search.set("tag", params.tag);
      if (params.userId) search.set("userId", params.userId);
      if (params.appVersion) search.set("appVersion", params.appVersion);
      if (params.device) search.set("device", params.device);
      if (params.text) search.set("text", params.text);
      if (params.limit) search.set("limit", params.limit.toString());

      const res = await fetch(`/api/logs?${search.toString()}`);
      if (!res.ok) throw new Error("Failed to load logs");
      return res.json();
    },
    staleTime: 1000 * 10,
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval * 1000 : false,
  });
}
