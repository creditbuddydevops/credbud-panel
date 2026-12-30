"use client";

import { useQuery } from "@tanstack/react-query";
import { useUiStore } from "@/store/useUiStore";

export function useIssues(status?: string, severity?: string) {
  const { dateRange, autoRefreshInterval } = useUiStore();

  return useQuery({
    queryKey: ["issues", status, severity, dateRange],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (severity) params.set("severity", severity);
      params.set("range", dateRange);

      const res = await fetch(`/api/errors?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load issues");
      const json = await res.json();
      return json.data;
    },
    staleTime: 1000 * 60 * 5,
    refetchInterval: autoRefreshInterval > 0 ? autoRefreshInterval * 1000 : false,
  });
}

export function useIssueDetail(fingerprint: string) {
  return useQuery({
    queryKey: ["issue", fingerprint],
    queryFn: async () => {
      const res = await fetch(`/api/errors/${fingerprint}`);
      if (!res.ok) throw new Error("Failed to load issue detail");
      const json = await res.json();
      return json.data;
    },
    staleTime: 1000 * 60,
  });
}
