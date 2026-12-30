"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useUiStore } from "@/store/useUiStore";
import type { SystemAlertItem, SystemAlertsPayload } from "@/app/api/notifications/feed/route";

const DISMISSED_STORAGE_KEY = "cb_dismissed_alerts_v1";

function loadDismissed(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(DISMISSED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveDismissed(map: Record<string, string>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event("cb:alerts-dismissed"));
  } catch {
    // Ignore storage quota errors
  }
}

export function useSystemAlerts() {
  const queryClient = useQueryClient();
  const { autoRefreshInterval } = useUiStore();
  const [dismissedMap, setDismissedMap] = useState<Record<string, string>>({});
  const seenFingerprintsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    const sync = () => setDismissedMap(loadDismissed());
    sync();
    window.addEventListener("cb:alerts-dismissed", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("cb:alerts-dismissed", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const query = useQuery<SystemAlertsPayload>({
    queryKey: ["system-alerts"],
    queryFn: async () => {
      const res = await fetch("/api/notifications/feed", { credentials: "same-origin" });
      if (!res.ok) throw new Error("Failed to load system alerts");
      const json = await res.json();
      return json.data as SystemAlertsPayload;
    },
    staleTime: 30_000,
    refetchInterval: autoRefreshInterval > 0 ? Math.max(autoRefreshInterval, 30) * 1000 : false,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const alerts = query.data?.alerts ?? [];

  // Toast only when a brand-new critical or warning alert appears after initial mount
  useEffect(() => {
    if (!query.data) return;
    const currentSet = new Set(query.data.alerts.map((a) => a.fingerprint));
    if (seenFingerprintsRef.current === null) {
      seenFingerprintsRef.current = currentSet;
      return;
    }

    for (const alert of query.data.alerts) {
      if (seenFingerprintsRef.current.has(alert.fingerprint)) continue;
      if (dismissedMap[alert.id] === alert.fingerprint) continue;
      if (alert.severity === "critical") {
        toast.error(alert.title, {
          description: alert.detail,
          duration: 8000,
        });
      } else if (alert.severity === "warning" && alert.category !== "config") {
        toast.warning(alert.title, {
          description: alert.detail,
          duration: 6000,
        });
      }
    }
    seenFingerprintsRef.current = currentSet;
  }, [query.data, dismissedMap]);

  const activeAlerts = useMemo<SystemAlertItem[]>(
    () => alerts.filter((a) => dismissedMap[a.id] !== a.fingerprint),
    [alerts, dismissedMap]
  );

  const dismissedCount = alerts.length - activeAlerts.length;

  const unreadCriticalCount = useMemo(
    () => activeAlerts.filter((a) => a.severity === "critical").length,
    [activeAlerts]
  );

  const unreadWarningCount = useMemo(
    () => activeAlerts.filter((a) => a.severity === "warning").length,
    [activeAlerts]
  );

  const dismiss = useCallback((alert: SystemAlertItem) => {
    setDismissedMap((prev) => {
      const next = { ...prev, [alert.id]: alert.fingerprint };
      saveDismissed(next);
      return next;
    });
  }, []);

  const markAllRead = useCallback(() => {
    setDismissedMap((prev) => {
      const next = { ...prev };
      for (const alert of alerts) {
        next[alert.id] = alert.fingerprint;
      }
      saveDismissed(next);
      return next;
    });
  }, [alerts]);

  const restoreAll = useCallback(() => {
    setDismissedMap({});
    saveDismissed({});
  }, []);

  const refreshNow = useCallback(async () => {
    const res = await fetch("/api/notifications/feed?fresh=1", { credentials: "same-origin" });
    if (res.ok) {
      const json = await res.json();
      queryClient.setQueryData(["system-alerts"], json.data);
    } else {
      await queryClient.invalidateQueries({ queryKey: ["system-alerts"] });
    }
  }, [queryClient]);

  return {
    alerts,
    activeAlerts,
    dismissedCount,
    unreadCount: activeAlerts.length,
    unreadCriticalCount,
    unreadWarningCount,
    counts: query.data?.counts ?? {
      critical: 0,
      warning: 0,
      info: 0,
      unresolvedIssues: 0,
      openComplaints: 0,
      fatal24h: 0,
      errorSpike1h: 0,
      activeIncidents: 0,
    },
    checkedAt: query.data?.checkedAt,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    dismiss,
    markAllRead,
    restoreAll,
    refreshNow,
  };
}
