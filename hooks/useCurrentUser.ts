"use client";

import { useEffect, useState } from "react";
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

export function useCurrentUser() {
  const router = useRouter();
  const [profile, setProfile] = useState<CurrentUserProfile>({
    uid: "",
    email: "",
    displayName: "Admin",
    initials: "CB",
    role: "Viewer",
    loading: true,
  });

  useEffect(() => {
    let active = true;

    fetch("/api/auth/session", { credentials: "same-origin" })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setProfile((prev) => ({ ...prev, loading: false }));
          return;
        }
        const data = await res.json();
        const user = data?.user;
        if (user) {
          const displayName = user.displayName || user.email?.split("@")[0] || "Admin";
          setProfile({
            uid: user.uid || "",
            email: user.email || "",
            displayName,
            initials: computeInitials(displayName),
            role: user.role || "Admin",
            loading: false,
          });
        } else {
          setProfile((prev) => ({ ...prev, loading: false }));
        }
      })
      .catch(() => {
        if (active) setProfile((prev) => ({ ...prev, loading: false }));
      });

    return () => {
      active = false;
    };
  }, []);

  const logout = async () => {
    try {
      await fetch("/api/auth/session", { method: "DELETE", credentials: "same-origin" });
      await signOut(auth).catch(() => {});
    } finally {
      router.push("/login");
      router.refresh();
    }
  };

  return { ...profile, logout };
}
