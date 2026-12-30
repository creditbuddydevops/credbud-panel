"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Share2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Clock,
  Users,
  Smartphone,
  Cpu,
  Send,
} from "lucide-react";
import { useIssueDetail } from "@/hooks/queries/useErrors";
import { StatusBadge } from "@/components/ui/Badges";
import { StackTraceViewer } from "@/components/ui/StackTraceViewer";
import { formatRelativeTime, formatTimestamp } from "@/lib/utils";
import { IssueStatus } from "@/types";
import { toast } from "sonner";

export default function ErrorDetailPage({
  params,
}: {
  params: { fingerprint: string };
}) {
  const { data: issueDetail, isLoading } = useIssueDetail(params.fingerprint);
  const issue = issueDetail || {
    fingerprint: params.fingerprint,
    title: "Crash Report",
    exception: "Loading exception...",
    count: 1,
    usersAffected: 1,
    firstSeen: new Date().toISOString(),
    lastSeen: new Date().toISOString(),
    status: "unresolved",
    stackTrace: "",
    events: [],
    distributions: { device: {}, version: {}, os: {} },
  };

  const [status, setStatus] = useState<string>(String(issue.status || "unresolved").toLowerCase());

  useEffect(() => {
    if (issueDetail?.status) {
      setStatus(String(issueDetail.status).toLowerCase());
    }
  }, [issueDetail?.status]);

  const versions: string[] = Array.isArray(issue.versions)
    ? issue.versions
    : Array.isArray(issue.appVersions)
    ? issue.appVersions
    : Object.keys(issue.distributions?.version || {});
  const osList = Object.keys(issue.distributions?.os || {});
  const deviceList = Object.keys(issue.distributions?.device || {});
  const exceptionName = issue.exceptionClass || issue.exception || "Exception";
  const occurrences = issue.occurrences ?? issue.count ?? 0;
  const stackTraceText = issue.sampleStackTrace || issue.stackTrace || "";
  const [commentText, setCommentText] = useState("");
  const [comments, setComments] = useState([
    {
      author: "Priya Iyer",
      role: "Admin",
      time: "2 hours ago",
      text: "Investigated user profiles collection. The null accountId happens when users complete registration but drop off before KYC OTP verify.",
    },
  ]);

  const handleStatusChange = (newStatus: IssueStatus) => {
    setStatus(newStatus);
    toast.success(`Issue status updated to ${newStatus}`);
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setComments([
      ...comments,
      {
        author: "Priyankar Padhy",
        role: "Owner",
        time: "Just now",
        text: commentText.trim(),
      },
    ]);
    setCommentText("");
    toast.success("Comment added to issue thread");
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Navigation & Status Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/errors"
            className="p-2 rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-muted hover:text-text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-text-muted bg-surface-elevated px-2 py-0.5 rounded border border-border">
                {issue.fingerprint}
              </span>
              <StatusBadge status={status} />
            </div>
            <h1 className="text-lg font-bold text-text-primary font-mono mt-1">
              {exceptionName}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Status selector */}
          <select
            value={status}
            onChange={(e) => handleStatusChange(e.target.value as IssueStatus)}
            className="px-3 py-1.5 text-xs font-semibold bg-surface-elevated border border-border rounded-xl text-text-primary focus:outline-none cursor-pointer"
          >
            <option value="unresolved">Unresolved</option>
            <option value="investigating">Investigating</option>
            <option value="resolved">Resolved</option>
            <option value="ignored">Ignored</option>
          </select>

          <button
            onClick={() => {
              navigator.clipboard.writeText(window.location.href);
              toast.success("Issue link copied to clipboard");
            }}
            className="p-2 rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-muted hover:text-text-primary transition-colors"
            title="Copy link"
          >
            <Share2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => toast.info("Opening GitHub issue draft modal...")}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-primary hover:bg-primary-hover text-white transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>GitHub Issue</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Total Events</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            {occurrences}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">
            Across {versions.length} {versions.length === 1 ? "version" : "versions"}
          </span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Users Affected</span>
          <div className="text-2xl font-bold font-mono text-text-primary mt-1">
            {issue.usersAffected}
          </div>
          <span className="text-[11px] text-danger mt-1 block">
            ~1.8% of daily sessions
          </span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">First Seen</span>
          <div className="text-sm font-semibold font-mono text-text-primary mt-2">
            {formatTimestamp(issue.firstSeen)}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">
            {formatRelativeTime(issue.firstSeen)}
          </span>
        </div>

        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
          <span className="text-xs font-medium text-text-muted">Last Seen</span>
          <div className="text-sm font-semibold font-mono text-text-primary mt-2">
            {formatTimestamp(issue.lastSeen)}
          </div>
          <span className="text-[11px] text-text-muted mt-1 block">
            {formatRelativeTime(issue.lastSeen)}
          </span>
        </div>
      </div>

      {/* Stack Trace & Breadcrumbs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Stack Trace (2 cols) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm space-y-3">
            <h3 className="text-sm font-semibold text-text-primary">
              Exception Message
            </h3>
            <p className="text-xs font-mono text-danger bg-danger/10 p-3 rounded-xl border border-danger/20 break-all">
              {issue.title}
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm space-y-3">
            <h3 className="text-sm font-semibold text-text-primary">
              Normalized Stack Trace
            </h3>
            <StackTraceViewer stackTrace={stackTraceText} />
          </div>

          {/* Breadcrumbs Trail */}
          {issue.breadcrumbs && (
            <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm space-y-3">
              <h3 className="text-sm font-semibold text-text-primary">
                Pre-crash Breadcrumbs Timeline
              </h3>
              <div className="space-y-2">
                {issue.breadcrumbs.map((b: any, idx: number) => (
                  <div
                    key={idx}
                    className="flex items-center gap-3 p-2 rounded-lg bg-surface-elevated border border-border text-xs font-mono"
                  >
                    <span className="text-text-muted shrink-0">{b.timestamp}</span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-surface uppercase font-bold text-text-muted border border-border shrink-0">
                      {b.type}
                    </span>
                    <span className="text-text-primary truncate">{b.message}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar: Tags & Comments (1 col) */}
        <div className="space-y-4">
          {/* Tags */}
          <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm space-y-3">
            <h3 className="text-sm font-semibold text-text-primary">Device & OS Tags</h3>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-border gap-3">
                <span className="text-text-muted shrink-0">OS Version</span>
                <span className="font-mono text-text-primary text-right">
                  {osList.length ? osList.join(", ") : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-border gap-3">
                <span className="text-text-muted shrink-0">Device Models</span>
                <span className="font-mono text-text-primary text-right">
                  {deviceList.length ? deviceList.join(", ") : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-border gap-3">
                <span className="text-text-muted shrink-0">App Versions</span>
                <span className="font-mono text-text-primary text-right">
                  {versions.length ? versions.join(", ") : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-border">
                <span className="text-text-muted">Rooted Devices</span>
                <span className="font-mono text-text-primary">0% (All clean)</span>
              </div>
            </div>
          </div>

          {/* Comments Discussion */}
          <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm space-y-4">
            <h3 className="text-sm font-semibold text-text-primary">
              Internal Team Discussion
            </h3>

            <div className="space-y-3">
              {comments.map((c: any, i: number) => (
                <div key={i} className="p-3 rounded-xl bg-surface-elevated border border-border text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-text-primary">{c.author}</span>
                    <span className="text-[10px] text-text-muted">{c.time}</span>
                  </div>
                  <p className="text-text-muted leading-relaxed">{c.text}</p>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddComment} className="flex gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Leave an engineering note..."
                className="flex-1 bg-surface-elevated border border-border rounded-xl px-3 py-2 text-xs text-text-primary focus:outline-none"
              />
              <button
                type="submit"
                className="p-2 rounded-xl bg-primary text-white hover:bg-primary-hover transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
