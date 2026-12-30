"use client";

import { useQuery } from "@tanstack/react-query";

export function useSessions(userId?: string) {
  return useQuery({
    queryKey: ["sessions", userId],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (userId) p.set("userId", userId);
      const res = await fetch(`/api/sessions?${p.toString()}`);
      if (!res.ok) throw new Error("Failed to load sessions");
      const json = await res.json();
      return json.data;
    },
    staleTime: 1000 * 30,
  });
}
