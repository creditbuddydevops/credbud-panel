"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Send, Smartphone, Bell, Loader2, RefreshCw, Info } from "lucide-react";
import { apiFetch } from "@/lib/apiFetch";
import { PushNotificationItem } from "@/types";
import { toast } from "sonner";

interface ExtendedNotificationItem extends PushNotificationItem {
  status?: string;
  fcmMessageId?: string | null;
  dispatchError?: string | null;
}

export default function PushNotificationsPage() {
  const [notifications, setNotifications] = useState<ExtendedNotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [title, setTitle] = useState("Your bill is due soon");
  const [body, setBody] = useState("Clear your upcoming statement today to avoid late charges.");
  const [audience, setAudience] = useState("all");
  const [deepLink, setDeepLink] = useState("creditbuddy://home");

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await apiFetch<{ data: ExtendedNotificationItem[] }>("/api/ops/notifications");
      setNotifications(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load notification history");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleSendPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;

    setSending(true);
    try {
      const res = await apiFetch<{ data: ExtendedNotificationItem }>("/api/ops/notifications", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          targetAudience: audience,
          deepLink: deepLink.trim(),
        }),
      });
      setNotifications((prev) => [res.data, ...prev]);
      toast.success(`Submitted FCM topic broadcast to "${audience}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to dispatch push notification");
      await loadNotifications();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Push notifications & FCM dispatcher
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Submit Firebase Cloud Messaging topic broadcasts via the server Admin SDK
          </p>
        </div>

        <button
          type="button"
          onClick={loadNotifications}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-primary transition-colors disabled:opacity-50 self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="p-4 rounded-xl border border-border bg-surface flex items-start gap-3 text-xs text-text-muted">
        <Info className="w-4 h-4 text-info shrink-0 mt-0.5" />
        <span>
          Topic broadcasts dispatch through FCM immediately, but Android devices only receive them once the mobile app subscribes to topics (<code className="font-mono text-text-primary">all</code>, <code className="font-mono text-text-primary">android_v2</code>, etc.). Current mobile build has not registered FCM topic subscriptions yet.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-5 rounded-2xl border border-border bg-surface space-y-4">
          <h3 className="text-sm font-semibold text-text-primary">Compose FCM message</h3>

          <form onSubmit={handleSendPush} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="push-title" className="block text-xs font-medium text-text-primary">
                Notification title
              </label>
              <input
                id="push-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="push-body" className="block text-xs font-medium text-text-primary">
                Message body
              </label>
              <textarea
                id="push-body"
                required
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="push-audience" className="block text-xs font-medium text-text-primary">
                  FCM topic
                </label>
                <select
                  id="push-audience"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                >
                  <option value="all">all</option>
                  <option value="android_v2">android_v2</option>
                  <option value="beta_testers">beta_testers</option>
                  <option value="inactive_users">inactive_users</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="push-link" className="block text-xs font-medium text-text-primary">
                  Deep link URI
                </label>
                <input
                  id="push-link"
                  type="text"
                  value={deepLink}
                  onChange={(e) => setDeepLink(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={sending}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {sending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{sending ? "Submitting..." : "Send via Firebase Admin FCM"}</span>
            </button>
          </form>
        </div>

        <div className="p-5 rounded-2xl border border-border bg-surface space-y-4 flex flex-col items-center">
          <div className="flex items-center gap-2 self-start">
            <Smartphone className="w-4 h-4 text-text-primary" />
            <h3 className="text-xs font-semibold text-text-primary">Android lockscreen preview</h3>
          </div>

          <div className="w-64 h-[400px] rounded-[28px] border border-border bg-[#141414] p-4 flex flex-col justify-start space-y-6 pt-10">
            <div className="text-center">
              <span className="text-2xl font-light text-[#F5F5F3] font-mono">14:30</span>
              <span className="text-[10px] text-[#9A9A96] block">Creditbuddy notification</span>
            </div>

            <div className="p-3 rounded-xl bg-[#1C1C1C] border border-[#2A2A2A] space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-[#9A9A96]">
                <span className="font-semibold text-[#F5F5F3] flex items-center gap-1">
                  <Bell className="w-3 h-3 text-[#D8FF54]" /> Creditbuddy
                </span>
                <span>now</span>
              </div>
              <h5 className="text-xs font-bold text-[#F5F5F3]">{title}</h5>
              <p className="text-[11px] text-[#B8B8B2] leading-tight">{body}</p>
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl border border-danger/30 bg-danger/10 text-xs text-danger">
          {errorMsg}
        </div>
      )}

      <div className="rounded-2xl border border-border bg-surface overflow-hidden">
        <div className="p-4 border-b border-border">
          <h3 className="text-sm font-semibold text-text-primary">Dispatch history</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-elevated/40 text-text-muted font-medium">
                <th className="py-3 px-4">Message</th>
                <th className="py-3 px-4">Topic</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">FCM message ID / error</th>
                <th className="py-3 px-4 text-right">Delivered</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-text-muted">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2" />
                    Loading dispatch history...
                  </td>
                </tr>
              ) : notifications.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-text-muted">
                    No push broadcasts recorded yet.
                  </td>
                </tr>
              ) : (
                notifications.map((n) => (
                  <tr key={n.id} className="hover:bg-surface-elevated/50 transition-colors">
                    <td className="py-3 px-4 max-w-sm">
                      <span className="font-semibold text-text-primary block">{n.title}</span>
                      <span className="text-[11px] text-text-muted line-clamp-1">{n.body}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-text-primary">
                      {n.targetAudience}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                          n.status === "failed"
                            ? "bg-danger/10 text-danger border-danger/30"
                            : "bg-success/10 text-success border-success/30"
                        }`}
                      >
                        {n.status || "recorded"}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-text-muted max-w-xs truncate">
                      {n.fcmMessageId || n.dispatchError || "—"}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-text-muted">
                      {n.deliveredCount > 0
                        ? `${((n.openedCount / n.deliveredCount) * 100).toFixed(1)}%`
                        : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
