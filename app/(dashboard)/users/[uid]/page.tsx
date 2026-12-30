"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  User,
  Shield,
  Smartphone,
  Activity,
  Database,
  AlertTriangle,
  LifeBuoy,
  Lock,
  RotateCcw,
  Trash2,
  Send,
  Key,
} from "lucide-react";
import { useUserDetail } from "@/hooks/queries/useUsers";
import { StatusBadge, SeverityBadge } from "@/components/ui/Badges";
import { JsonViewer } from "@/components/ui/JsonViewer";
import { formatRelativeTime, formatTimestamp } from "@/lib/utils";
import { toast } from "sonner";

export default function UserDetailPage({
  params,
}: {
  params: { uid: string };
}) {
  const { data: userDetail, isLoading } = useUserDetail(params.uid);
  const user = userDetail?.profile || {
    uid: params.uid,
    displayName: "User Profile",
    email: "Loading user...",
    disabled: false,
    createdAt: new Date().toISOString(),
  };
  const sessions = userDetail?.sessions || [];
  const logs = userDetail?.logs || [];
  const devices = userDetail?.devices || [];

  const [activeTab, setActiveTab] = useState<
    "profile" | "activity" | "data" | "errors" | "devices" | "support"
  >("profile");

  const [notes, setNotes] = useState([
    { author: "Karan Mehra (Support)", text: "Customer reported transaction timeout during Diwali promo. Refund processed automatically.", time: "1 day ago" },
  ]);
  const [newNote, setNewNote] = useState("");

  const handleAction = (action: string) => {
    toast.success(`Action '${action}' performed on user ${user.uid}`);
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.trim()) return;
    setNotes([
      ...notes,
      { author: "Priyankar Padhy (Owner)", text: newNote.trim(), time: "Just now" },
    ]);
    setNewNote("");
    toast.success("Support note attached to user profile");
  };

  const sampleUserDoc = {
    uid: user.uid,
    displayName: user.displayName,
    email: user.email,
    phone: user.phone || "+91 98201 44820",
    kycStatus: "VERIFIED",
    creditScore: 782,
    accountsLinked: ["HDFC_****8812", "ICICI_****4102"],
    createdAt: user.createdAt,
    lastActiveAt: user.lastActiveAt,
    fcmToken: "fcm_e4k8...masked_for_security",
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/users"
            className="p-2 rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-muted hover:text-text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/20 text-primary font-bold flex items-center justify-center text-sm">
              {user.displayName[0]}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-text-primary">
                  {user.displayName}
                </h1>
                <StatusBadge status={user.status} />
              </div>
              <span className="font-mono text-xs text-text-muted">{user.uid}</span>
            </div>
          </div>
        </div>

        {/* Quick User Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleAction("Revoke Sessions")}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-primary transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Revoke Sessions</span>
          </button>
          <button
            onClick={() => handleAction("Send Password Reset")}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-primary transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Reset Password</span>
          </button>
          <button
            onClick={() => handleAction("Set Custom Claim")}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-primary hover:bg-primary-hover text-white transition-colors"
          >
            <Key className="w-3.5 h-3.5" />
            <span>Set Claim</span>
          </button>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-1 border-b border-border pb-px overflow-x-auto">
        {[
          { key: "profile", label: "Profile & Identity", icon: User },
          { key: "activity", label: "Activity Timeline", icon: Activity },
          { key: "data", label: "Firestore Data", icon: Database },
          { key: "errors", label: "Errors & Logs", icon: AlertTriangle },
          { key: "devices", label: "Devices & Push", icon: Smartphone },
          { key: "support", label: "Support & Notes", icon: LifeBuoy },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                isActive
                  ? "border-primary text-primary"
                  : "border-transparent text-text-muted hover:text-text-primary"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Panels */}
      {activeTab === "profile" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-5 rounded-2xl border border-border bg-surface space-y-4">
            <h3 className="text-sm font-semibold text-text-primary">
              Account Attributes
            </h3>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-border">
                <span className="text-text-muted">Display Name:</span>
                <span className="font-medium text-text-primary">{user.displayName}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border">
                <span className="text-text-muted">Email:</span>
                <span className="font-mono text-text-primary">{user.email}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border">
                <span className="text-text-muted">Phone:</span>
                <span className="font-mono text-text-primary">{user.phone || "—"}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border">
                <span className="text-text-muted">Auth Provider:</span>
                <span className="font-mono uppercase text-accent">{user.authProviders.join(", ")}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border">
                <span className="text-text-muted">Created:</span>
                <span className="text-text-primary">{formatTimestamp(user.createdAt)}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-text-muted">Last Active:</span>
                <span className="text-text-primary">{formatRelativeTime(user.lastActiveAt)}</span>
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl border border-border bg-surface space-y-4">
            <h3 className="text-sm font-semibold text-text-primary">
              Client & App Environment
            </h3>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-1.5 border-b border-border">
                <span className="text-text-muted">Installed Version:</span>
                <span className="font-mono text-text-primary">{user.appVersion}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border">
                <span className="text-text-muted">Primary Device:</span>
                <span className="text-text-primary">{user.device}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border">
                <span className="text-text-muted">Country:</span>
                <span className="text-text-primary">{user.country}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-border">
                <span className="text-text-muted">30-day Error Count:</span>
                <span className={`font-bold font-mono ${user.errorCount30d > 0 ? "text-danger" : "text-success"}`}>
                  {user.errorCount30d} events
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "activity" && (
        <div className="p-5 rounded-2xl border border-border bg-surface space-y-4">
          <h3 className="text-sm font-semibold text-text-primary">
            Session & Navigation Trail
          </h3>
          <div className="space-y-3">
            {[
              { time: "14:20:12", type: "SCREEN", desc: "Navigated to HomeDashboardFragment" },
              { time: "14:20:15", type: "API", desc: "POST /api/v1/auth/refresh -> 200 OK (84ms)" },
              { time: "14:21:04", type: "ACTION", desc: "Tapped PayCreditCardBill" },
              { time: "14:21:45", type: "EVENT", desc: "analytics.track('bill_paid_success', { amount: 4500 })" },
            ].map((act, i) => (
              <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-surface-elevated border border-border text-xs">
                <span className="font-mono text-text-muted">{act.time}</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-surface border border-border text-primary font-mono">
                  {act.type}
                </span>
                <span className="text-text-primary font-mono">{act.desc}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "data" && (
        <div className="p-5 rounded-2xl border border-border bg-surface space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-text-primary">
              Firestore User Document <span className="font-mono text-text-muted">users/{user.uid}</span>
            </h3>
            <button
              onClick={() => toast.success("Document updated safely with audit trail")}
              className="px-3 py-1 text-xs font-semibold rounded-lg bg-primary text-white"
            >
              Save Changes
            </button>
          </div>
          <JsonViewer data={sampleUserDoc} />
        </div>
      )}

      {activeTab === "errors" && (
        <div className="p-5 rounded-2xl border border-border bg-surface space-y-4">
          <h3 className="text-sm font-semibold text-text-primary">
            Recent Client Logs For User
          </h3>
          <div className="space-y-2">
            {logs.length === 0 ? (
              <p className="text-xs text-text-muted py-6 text-center">No client logs or errors found for this user.</p>
            ) : (
              logs.map((log: any) => (
                <div key={log.id} className="p-3 rounded-xl bg-surface-elevated border border-border text-xs flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <SeverityBadge severity={log.level} />
                    <span className="font-mono text-text-primary">{log.message}</span>
                  </div>
                  <span className="text-text-muted font-mono">{formatRelativeTime(log.timestamp)}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {activeTab === "devices" && (
        <div className="p-5 rounded-2xl border border-border bg-surface space-y-4">
          <h3 className="text-sm font-semibold text-text-primary">
            Registered Devices & Tokens
          </h3>
          <div className="p-4 rounded-xl bg-surface-elevated border border-border flex items-center justify-between text-xs">
            <div className="flex items-center gap-3">
              <Smartphone className="w-5 h-5 text-primary" />
              <div>
                <span className="font-semibold text-text-primary block">{user.device}</span>
                <span className="text-text-muted text-[11px] font-mono">Android 14 &bull; Push token active</span>
              </div>
            </div>
            <button
              onClick={() => toast.success("Push token revoked for device")}
              className="px-2.5 py-1 text-xs text-danger hover:bg-danger/10 rounded-lg border border-danger/30"
            >
              Revoke Token
            </button>
          </div>
        </div>
      )}

      {activeTab === "support" && (
        <div className="p-5 rounded-2xl border border-border bg-surface space-y-4">
          <h3 className="text-sm font-semibold text-text-primary">
            Internal Support Notes
          </h3>
          <div className="space-y-3">
            {notes.map((n, idx) => (
              <div key={idx} className="p-3 rounded-xl bg-surface-elevated border border-border text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-text-primary">{n.author}</span>
                  <span className="text-text-muted text-[10px]">{n.time}</span>
                </div>
                <p className="text-text-muted">{n.text}</p>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddNote} className="flex gap-2 pt-2">
            <input
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Add internal note about this user..."
              className="flex-1 bg-surface-elevated border border-border rounded-xl px-3 py-2 text-xs text-text-primary focus:outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-hover transition-colors"
            >
              Add Note
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
