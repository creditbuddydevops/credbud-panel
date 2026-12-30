"use client";

import React, { useState, useEffect } from "react";
import { Send, Smartphone, Plus, CheckCircle, Bell, ArrowRight } from "lucide-react";
import { collection, onSnapshot, addDoc } from "firebase/firestore";
import { db } from "@/lib/firebaseClient";
import { PushNotificationItem } from "@/types";
import { toast } from "sonner";

export default function PushNotificationsPage() {
  const [notifications, setNotifications] = useState<PushNotificationItem[]>([]);
  const [title, setTitle] = useState("Your Bill is Due Soon");
  const [body, setBody] = useState("Avoid late charges of up to ₹1,200. Clear your HDFC bill today.");
  const [audience, setAudience] = useState("all");
  const [deepLink, setDeepLink] = useState("credbud://bill/pay");

  useEffect(() => {
    try {
      const unsub = onSnapshot(collection(db, "notifications"), (snap) => {
        const live: PushNotificationItem[] = [];
        snap.forEach((doc) => {
          live.push({ id: doc.id, ...doc.data() } as unknown as PushNotificationItem);
        });
        setNotifications(live);
      });
      return () => unsub();
    } catch {
      // Graceful
    }
  }, []);

  const handleSendPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;

    try {
      await addDoc(collection(db, "notifications"), {
        title: title.trim(),
        body: body.trim(),
        targetAudience: audience,
        deepLink: deepLink.trim(),
        sentAt: new Date().toISOString(),
        sentCount: 1,
        deliveredCount: 1,
        openedCount: 0,
        failedCount: 0,
      });
      toast.success("Push notification dispatched via Firebase Cloud Messaging (FCM)");
    } catch (err: any) {
      toast.error(`Failed to send push notification: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          Push Notifications & FCM Dispatcher
        </h1>
        <p className="text-xs text-text-muted mt-1">
          Broadcast targeted push alerts to Android devices with delivery telemetry and CTR tracking
        </p>
      </div>

      {/* Main Split: Composer (2 cols) + Push Notification Lockscreen Preview (1 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Composer Form */}
        <div className="lg:col-span-2 p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-4">
          <h3 className="text-sm font-semibold text-text-primary">
            Compose FCM Push Message
          </h3>

          <form onSubmit={handleSendPush} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-primary">Notification Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-primary">Message Body</label>
              <textarea
                required
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-primary">Audience Segment</label>
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                >
                  <option value="all">All Active Users</option>
                  <option value="android_v2">Android v2.4.0 Cohort</option>
                  <option value="beta_testers">Beta Testers (Internal)</option>
                  <option value="inactive_users">Dormant Users (&gt; 14 days)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-primary">Deep Link URI</label>
                <input
                  type="text"
                  value={deepLink}
                  onChange={(e) => setDeepLink(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-semibold transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send via Firebase Admin FCM</span>
            </button>
          </form>
        </div>

        {/* Lockscreen Preview */}
        <div className="p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-4 flex flex-col items-center">
          <div className="flex items-center gap-2 self-start">
            <Smartphone className="w-4 h-4 text-primary" />
            <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wider">
              Android Lockscreen Preview
            </h3>
          </div>

          <div className="w-64 h-[440px] rounded-[32px] border-4 border-border bg-[#090D16] p-4 flex flex-col justify-start shadow-2xl relative space-y-6 pt-10">
            <div className="text-center">
              <span className="text-2xl font-light text-text-primary font-mono">14:30</span>
              <span className="text-[10px] text-text-muted block">Thursday, October 17</span>
            </div>

            {/* Android System Notification Card */}
            <div className="p-3 rounded-2xl bg-surface/90 border border-border shadow-lg space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-text-muted">
                <span className="font-semibold text-text-primary flex items-center gap-1">
                  <Bell className="w-3 h-3 text-primary" /> CredBud
                </span>
                <span>now</span>
              </div>
              <h5 className="text-xs font-bold text-text-primary">{title}</h5>
              <p className="text-[11px] text-text-muted leading-tight">{body}</p>
            </div>
          </div>
        </div>
      </div>

      {/* History Table */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
        <div className="p-4 border-b border-border">
          <h3 className="text-sm font-semibold text-text-primary">
            Push Dispatch History
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-elevated/40 text-text-muted font-medium">
                <th className="py-3 px-4">Message Title & Body</th>
                <th className="py-3 px-4">Audience</th>
                <th className="py-3 px-4 text-right">Sent</th>
                <th className="py-3 px-4 text-right">Delivered</th>
                <th className="py-3 px-4 text-right">Opened (CTR)</th>
                <th className="py-3 px-4 text-right">Failed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {notifications.map((n) => (
                <tr key={n.id} className="hover:bg-surface-elevated/50 transition-colors">
                  <td className="py-3 px-4 max-w-sm">
                    <span className="font-semibold text-text-primary block">{n.title}</span>
                    <span className="text-[11px] text-text-muted line-clamp-1">{n.body}</span>
                  </td>
                  <td className="py-3 px-4 font-mono text-accent text-[11px]">
                    {n.targetAudience}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-text-muted">
                    {n.sentCount.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-text-muted">
                    {n.deliveredCount.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-primary">
                    {((n.openedCount / n.deliveredCount) * 100).toFixed(1)}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-danger">
                    {n.failedCount.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
