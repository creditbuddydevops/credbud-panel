"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { auth, signOut } from "@/lib/firebaseClient";

export interface CurrentUserProfile {
  uid: string;
  email: string;
  displayName: string;
  initials: string;
  role: string;
  loading: boolean;
}

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (name.slice(0, 2) || "CB").toUpperCase();
}

const FALLBACK_PROFILE: CurrentUserProfile = {
  uid: "",
  email: "",
  displayName: "Admin",
  initials: "CB",
  role: "Viewer",
  loading: false,
};

export function useCurrentUser() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<CurrentUserProfile>({
    queryKey: ["current-user"],
    queryFn: async () => {
      const res = await fetch("/api/auth/session", { credentials: "same-origin" });
      if (!res.ok) return FALLBACK_PROFILE;
      const json = await res.json();
      const user = json?.user;
      if (!user) return FALLBACK_PROFILE;
      const displayName = user.displayName || user.email?.split("@")[0] || "Admin";
      return {
        uid: user.uid || "",
        email: user.email || "",
        displayName,
        initials: computeInitials(displayName),
        role: user.role || "Admin",
        loading: false,
      };
    },
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    retry: 1,
  });

  const logout = async () => {
    try {
      await fetch("/api/auth/session", { method: "DELETE", credentials: "same-origin" });
      await signOut(auth).catch(() => {});
      queryClient.clear();
    } finally {
      router.push("/login");
      router.refresh();
    }
  };

  return { ...(data || FALLBACK_PROFILE), loading: isLoading, logout };
}
