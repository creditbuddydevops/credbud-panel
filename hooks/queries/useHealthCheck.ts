"use client";

import { useQuery } from "@tanstack/react-query";

export interface HealthCheckData {
  configured: boolean;
  firestoreConnected: boolean;
  authConnected: boolean;
  collections: {
    app_logs: { latest: string | null; active24h: boolean };
    events: { latest: string | null; active24h: boolean };
    sessions: { latest: string | null; active24h: boolean };
    presence: { latest: string | null; active24h: boolean };
  };
  message: string;
}

export function useHealthCheck() {
  return useQuery<HealthCheckData>({
    queryKey: ["health-check"],
    queryFn: async () => {
      const res = await fetch("/api/health-check");
      if (!res.ok) throw new Error("Health check query failed");
      return res.json();
    },
    staleTime: 1000 * 30, // 30s
  });
}
