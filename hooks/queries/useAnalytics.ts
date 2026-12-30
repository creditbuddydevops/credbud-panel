"use client";

import { useQuery } from "@tanstack/react-query";
import { useUiStore } from "@/store/useUiStore";

export function useAnalytics() {
  const { dateRange } = useUiStore();

  return useQuery({
    queryKey: ["analytics", dateRange],
    queryFn: async () => {
      const res = await fetch(`/api/analytics?range=${dateRange}`);
      if (!res.ok) throw new Error("Failed to load analytics");
      const json = await res.json();
      return json.data;
    },
    staleTime: 1000 * 60 * 5,
  });
}

export function useDevices() {
  return useQuery({
    queryKey: ["devices-breakdown"],
    queryFn: async () => {
      const res = await fetch("/api/devices");
      if (!res.ok) throw new Error("Failed to load devices");
      const json = await res.json();
      return json.data;
    },
    staleTime: 1000 * 60 * 5,
  });
}

export function useGeography() {
  return useQuery({
    queryKey: ["geography-data"],
    queryFn: async () => {
      const res = await fetch("/api/analytics?type=geography");
      if (!res.ok) throw new Error("Failed to load geography data");
      const json = await res.json();
      return json.data;
    },
    staleTime: 1000 * 60 * 5,
  });
}
