"use client";

import { useQuery } from "@tanstack/react-query";

export function useUsers(search?: string, limit: number = 50) {
  return useQuery({
    queryKey: ["users", search, limit],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (search) p.set("search", search);
      p.set("limit", limit.toString());

      const res = await fetch(`/api/users?${p.toString()}`);
      if (!res.ok) throw new Error("Failed to load users");
      return res.json();
    },
    staleTime: 1000 * 60,
  });
}

export function useUserDetail(uid: string) {
  return useQuery({
    queryKey: ["user-detail", uid],
    queryFn: async () => {
      const res = await fetch(`/api/users/${uid}`);
      if (!res.ok) throw new Error("Failed to load user detail");
      const json = await res.json();
      return json.data;
    },
    staleTime: 1000 * 60,
  });
}
