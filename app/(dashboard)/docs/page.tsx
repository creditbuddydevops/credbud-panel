"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Copy,
  Check,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Database,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Terminal,
  FileCode2,
  Menu,
  X,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { formatDistanceToNow, parseISO } from "date-fns";
import { useHealthCheck } from "@/hooks/queries/useHealthCheck";
import {
  AGENT_PLAYBOOKS,
  ALL_DOC_PAGES,
  DOC_GROUPS,
  type AgentPlaybook,
  type DocBlock,
  type DocPage,
} from "@/lib/docs/content";
import { cn } from "@/lib/utils";

const PLAYBOOKS_VIEW_ID = "__agent_playbooks__";

function renderInlineCode(text: string): React.ReactNode {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) =>
    part.startsWith("`") && part.endsWith("`") ? (
      <code
        key={idx}
        className="font-mono text-[12px] px-1.5 py-0.5 rounded bg-surface-elevated border border-border text-text-primary"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function downloadMarkdown(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast.success(`Downloaded ${filename}`);
}

export default function DocsPortalPage() {
  const [activeId, setActiveId] = useState<string>(ALL_DOC_PAGES[0]?.id || "overview");
  const [query, setQuery] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [expandedPlaybook, setExpandedPlaybook] = useState<string>(AGENT_PLAYBOOKS[0].id);
  const searchRef = useRef<HTMLInputElement>(null);

  const { data: health, isLoading: healthLoading, isRefetching: healthRefetching, refetch: refetchHealth } =
    useHealthCheck();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "/" || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")) &&
          document.activeElement?.tagName !== "INPUT" &&
          document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape" && document.activeElement === searchRef.current) {
        setQuery("");
        searchRef.current?.blur();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const copyText = (key: string, value: string, label = "Copied to clipboard") => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    toast.success(label);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const normalizedQuery = query.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!normalizedQuery) return null;

    const pages: Array<{ page: DocPage; snippet: string }> = [];
    for (const page of ALL_DOC_PAGES) {
      const hay = [
        page.title,
        page.summary,
        page.scope,
        ...page.tags,
        ...page.blocks.map((b) => {
          if (b.type === "heading" || b.type === "paragraph") return b.text;
          if (b.type === "callout") return `${b.title} ${b.text}`;
          if (b.type === "list") return b.items.join(" ");
          if (b.type === "code") return `${b.label} ${b.code}`;
          return [...b.headers, ...b.rows.flat()].join(" ");
        }),
      ]
        .join(" ")
        .toLowerCase();
      if (hay.includes(normalizedQuery)) {
        pages.push({ page, snippet: page.summary });
      }
    }

    const playbooks: AgentPlaybook[] = AGENT_PLAYBOOKS.filter((pb) => {
      const hay = [pb.title, pb.filename, pb.summary, pb.audience, ...pb.tags, pb.content]
        .join(" ")
        .toLowerCase();
      return hay.includes(normalizedQuery);
    });

    return { pages, playbooks };
  }, [normalizedQuery]);

  const activePage = ALL_DOC_PAGES.find((p) => p.id === activeId) || ALL_DOC_PAGES[0];
  const isPlaybooksView = activeId === PLAYBOOKS_VIEW_ID;

  const navSequence = [...ALL_DOC_PAGES.map((p) => ({ id: p.id, title: p.title })), { id: PLAYBOOKS_VIEW_ID, title: "agent.md playbooks" }];
  const currentIdx = navSequence.findIndex((item) => item.id === activeId);
  const prevItem = currentIdx > 0 ? navSequence[currentIdx - 1] : null;
  const nextItem = currentIdx >= 0 && currentIdx < navSequence.length - 1 ? navSequence[currentIdx + 1] : null;

  const headings = isPlaybooksView
    ? AGENT_PLAYBOOKS.map((pb) => ({ id: pb.id, text: pb.title }))
    : activePage.blocks.filter((b): b is Extract<DocBlock, { type: "heading" }> => b.type === "heading");

  const selectDoc = (id: string, playbookId?: string) => {
    setActiveId(id);
    if (playbookId) setExpandedPlaybook(playbookId);
    setQuery("");
    setMobileNavOpen(false);
  };

  const pipelineCollections = [
    { id: "app_logs", label: "app_logs", status: health?.collections?.app_logs },
    { id: "events", label: "events", status: health?.collections?.events },
    { id: "sessions", label: "sessions", status: health?.collections?.sessions },
    { id: "presence", label: "presence", status: health?.collections?.presence },
  ];

  return (
    <div className="space-y-6 pb-16">
      {/* Top Docs Header & Search */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-border bg-surface text-[11px] font-mono text-text-muted">
            <Lock className="w-3 h-3 text-brand-lime" />
            <span>Dashboard-only internal docs</span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.03em]">
            Creditbuddy{" "}
            <span className="font-serif italic font-normal text-brand-lavender">
              documentation
            </span>
          </h1>
          <p className="text-sm text-text-muted max-w-[65ch]">
            Architecture, live sync contracts, security rules, runbooks, and copy-ready{" "}
            <code className="font-mono text-xs text-text-primary">agent.md</code> playbooks for the Android app and control panel.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full lg:w-[360px] shrink-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            className="lg:hidden p-2.5 rounded-xl border border-border bg-surface text-text-primary"
            aria-label="Toggle docs navigation"
          >
            {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search docs, APIs, fields, agent.md..."
              className="w-full pl-10 pr-12 py-2.5 text-sm rounded-xl border border-border bg-surface text-text-primary placeholder:text-text-muted focus:outline-none focus:border-brand-lime"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[10px] px-1.5 py-0.5 rounded border border-border bg-surface-elevated text-text-muted">
              /
            </span>
          </div>
        </div>
      </div>

      {/* Instant Search Results Panel */}
      {searchResults && (
        <div className="rounded-xl border border-border bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-mono text-text-muted">
              {searchResults.pages.length + searchResults.playbooks.length} result(s) for &quot;{query}&quot;
            </p>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="text-xs text-text-muted hover:text-text-primary"
            >
              Clear
            </button>
          </div>

          {searchResults.pages.length === 0 && searchResults.playbooks.length === 0 ? (
            <p className="text-sm text-text-muted py-2">
              No matching pages or agent playbooks found. Try searching{" "}
              <code className="font-mono text-xs">borrow_config</code>,{" "}
              <code className="font-mono text-xs">resend</code>, or{" "}
              <code className="font-mono text-xs">apk</code>.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {searchResults.pages.map(({ page, snippet }) => (
                <button
                  key={page.id}
                  type="button"
                  onClick={() => selectDoc(page.id)}
                  className="text-left p-4 rounded-xl border border-border bg-surface-elevated hover:border-brand-lime transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-text-primary">{page.title}</span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded border border-border text-text-muted">
                      {page.scope}
                    </span>
                  </div>
                  <p className="text-xs text-text-muted line-clamp-2">{snippet}</p>
                </button>
              ))}
              {searchResults.playbooks.map((pb) => (
                <button
                  key={pb.id}
                  type="button"
                  onClick={() => selectDoc(PLAYBOOKS_VIEW_ID, pb.id)}
                  className="text-left p-4 rounded-xl border border-border bg-surface-elevated hover:border-brand-lavender transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-text-primary">{pb.title}</span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-brand-lavender text-brand-carbon font-semibold">
                      {pb.filename}
                    </span>
                  </div>
                  <p className="text-xs text-text-muted line-clamp-2">{pb.summary}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3-Column Docs Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Navigation */}
        <aside
          className={cn(
            "lg:col-span-3 xl:col-span-2 space-y-6 lg:sticky lg:top-4",
            mobileNavOpen ? "block" : "hidden lg:block"
          )}
        >
          {DOC_GROUPS.map((group) => (
            <div key={group.id} className="space-y-1">
              <p className="px-2.5 text-[11px] font-medium text-text-muted mb-1.5">{group.title}</p>
              <nav className="space-y-0.5">
                {group.pages.map((page) => {
                  const isActive = activeId === page.id;
                  return (
                    <button
                      key={page.id}
                      type="button"
                      onClick={() => selectDoc(page.id)}
                      className={cn(
                        "w-full text-left px-2.5 py-2 rounded-lg text-[13px] transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "text-text-muted hover:text-text-primary hover:bg-surface"
                      )}
                    >
                      {page.title}
                    </button>
                  );
                })}
              </nav>
            </div>
          ))}

          {/* Dedicated agent.md entry */}
          <div className="space-y-1 pt-3 border-t border-border">
            <p className="px-2.5 text-[11px] font-medium text-text-muted mb-1.5">AI agent library</p>
            <button
              type="button"
              onClick={() => selectDoc(PLAYBOOKS_VIEW_ID)}
              className={cn(
                "w-full text-left px-2.5 py-2 rounded-lg text-[13px] flex items-center gap-2 transition-colors",
                isPlaybooksView
                  ? "bg-brand-lime text-brand-carbon font-semibold"
                  : "text-text-primary hover:bg-surface border border-border"
              )}
            >
              <FileCode2 className="w-4 h-4 shrink-0" />
              <span>agent.md playbooks</span>
            </button>
          </div>
        </aside>

        {/* Center Content */}
        <article className="lg:col-span-9 xl:col-span-8 min-w-0">
          {isPlaybooksView ? (
            <div className="space-y-6 max-w-[780px]">
              <div className="space-y-2">
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-brand-lime text-brand-carbon font-bold">
                  6 playbooks ready
                </span>
                <h2 className="font-display text-2xl font-bold tracking-[-0.02em]">
                  Copy-paste <code className="font-mono text-xl">agent.md</code> playbooks
                </h2>
                <p className="text-sm text-text-muted leading-relaxed">
                  Give any teammate&apos;s coding agent exact Creditbuddy architecture, security constraints, file paths, and verification commands in one click.
                </p>
              </div>

              <div className="space-y-4">
                {AGENT_PLAYBOOKS.map((pb) => {
                  const isOpen = expandedPlaybook === pb.id;
                  const copyId = `pb-${pb.id}`;
                  return (
                    <div
                      key={pb.id}
                      id={pb.id}
                      className="rounded-xl border border-border bg-surface overflow-hidden"
                    >
                      <div className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-base font-bold text-text-primary">
                              {pb.title}
                            </h3>
                            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-surface-elevated border border-border text-text-muted">
                              {pb.filename}
                            </span>
                          </div>
                          <p className="text-xs text-text-muted leading-relaxed">{pb.summary}</p>
                          <p className="text-[11px] text-text-muted font-mono">For: {pb.audience}</p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => copyText(copyId, pb.content, `Copied ${pb.filename}`)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
                          >
                            {copiedKey === copyId ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            {copiedKey === copyId ? "Copied" : "Copy"}
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadMarkdown(pb.filename, pb.content)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface-elevated text-xs font-semibold hover:bg-border/60"
                          >
                            <Download className="w-3.5 h-3.5" /> .md
                          </button>
                          <button
                            type="button"
                            onClick={() => setExpandedPlaybook(isOpen ? "" : pb.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-border text-xs text-text-muted hover:text-text-primary"
                          >
                            {isOpen ? "Hide" : "Preview"}
                          </button>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="border-t border-border bg-[#141414] p-5 overflow-x-auto">
                          <pre className="font-mono text-xs text-[#E8E8E2] leading-relaxed whitespace-pre-wrap">
                            <code>{pb.content}</code>
                          </pre>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-6 max-w-[760px]">
              {/* Page Title */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 font-mono text-[11px] text-text-muted">
                  <span className="px-2 py-0.5 rounded border border-border bg-surface">
                    {activePage.scope}
                  </span>
                  <span>Updated {activePage.updated}</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-text-primary">
                  {activePage.title}
                </h2>
                <p className="text-sm text-text-muted leading-relaxed">{activePage.summary}</p>
              </div>

              {/* Quick shortcut banner to agent.md on Overview */}
              {activePage.id === "overview" && (
                <div className="p-5 rounded-xl border border-border bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="font-display text-sm font-bold flex items-center gap-2">
                      <Terminal className="w-4 h-4 text-brand-lime" />
                      Hand context straight to your coding agent
                    </p>
                    <p className="text-xs text-text-muted">
                      Open the <code className="font-mono text-text-primary">agent.md</code> library for 6 ready-to-paste playbooks covering Android, dashboard, sync, security, and ops.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectDoc(PLAYBOOKS_VIEW_ID)}
                    className="px-4 py-2 rounded-lg bg-brand-lime text-brand-carbon text-xs font-bold shrink-0"
                  >
                    Open agent.md library
                  </button>
                </div>
              )}

              {/* Live Firebase Pipeline Health Check on Overview */}
              {activePage.id === "overview" && (
                <div className="p-5 rounded-xl border border-border bg-surface space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          health?.configured && health?.firestoreConnected
                            ? "bg-success/15 text-success"
                            : health?.configured
                            ? "bg-warning/15 text-warning"
                            : "bg-danger/15 text-danger"
                        }`}
                      >
                        {health?.configured && health?.firestoreConnected ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : health?.configured ? (
                          <AlertTriangle className="w-5 h-5" />
                        ) : (
                          <XCircle className="w-5 h-5" />
                        )}
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-text-primary">
                          Live Firebase pipeline status
                        </h3>
                        <p className="text-xs text-text-muted">
                          {health?.message || "Checking Firestore and Auth Admin..."}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        refetchHealth();
                        toast.info("Re-testing Firebase connection...");
                      }}
                      disabled={healthLoading || healthRefetching}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface-elevated text-xs font-semibold disabled:opacity-50 shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${healthRefetching ? "animate-spin" : ""}`} />
                      Test connection
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {pipelineCollections.map((col) => {
                      const isActive = Boolean(col.status?.active24h);
                      const hasData = Boolean(col.status?.latest);
                      return (
                        <div
                          key={col.id}
                          className="p-3 rounded-lg border border-border bg-surface-elevated space-y-1"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[11px] font-semibold">{col.label}</span>
                            <span
                              className={`h-2 w-2 rounded-full ${
                                isActive ? "bg-success" : hasData ? "bg-warning" : "bg-text-muted/40"
                              }`}
                            />
                          </div>
                          <p className="font-mono text-[10px] text-text-muted truncate">
                            {col.status?.latest
                              ? formatDistanceToNow(parseISO(col.status.latest), { addSuffix: true })
                              : "Empty"}
                          </p>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5" />
                      Firestore:{" "}
                      <strong className={health?.firestoreConnected ? "text-success" : "text-danger"}>
                        {health?.firestoreConnected ? "Connected" : "Offline"}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Auth Admin:{" "}
                      <strong className={health?.authConnected ? "text-success" : "text-danger"}>
                        {health?.authConnected ? "Connected" : "Offline"}
                      </strong>
                    </span>
                  </div>
                </div>
              )}

              {/* Structured Doc Blocks */}
              <div className="space-y-5">
                {activePage.blocks.map((block, i) => {
                  if (block.type === "heading") {
                    return (
                      <h3
                        key={block.id}
                        id={block.id}
                        className="font-display text-lg font-bold tracking-[-0.015em] text-text-primary pt-3 border-t border-border/60 first:border-t-0 first:pt-0"
                      >
                        {block.text}
                      </h3>
                    );
                  }
                  if (block.type === "paragraph") {
                    return (
                      <p key={i} className="text-sm text-text-muted leading-[1.7] max-w-[68ch]">
                        {renderInlineCode(block.text)}
                      </p>
                    );
                  }
                  if (block.type === "callout") {
                    return (
                      <div
                        key={i}
                        className={cn(
                          "p-4 rounded-xl border space-y-1",
                          block.tone === "lime"
                            ? "border-brand-lime/50 bg-brand-lime/10"
                            : block.tone === "warning"
                            ? "border-warning/40 bg-warning/10"
                            : "border-border bg-surface"
                        )}
                      >
                        <p className="text-xs font-bold text-text-primary">{block.title}</p>
                        <p className="text-xs text-text-muted leading-relaxed">
                          {renderInlineCode(block.text)}
                        </p>
                      </div>
                    );
                  }
                  if (block.type === "list") {
                    return (
                      <ul key={i} className="space-y-2 text-sm text-text-muted leading-[1.65] list-disc pl-5">
                        {block.items.map((item, j) => (
                          <li key={j}>{renderInlineCode(item)}</li>
                        ))}
                      </ul>
                    );
                  }
                  if (block.type === "code") {
                    const key = `code-${activePage.id}-${i}`;
                    return (
                      <div key={key} className="rounded-xl border border-border overflow-hidden bg-[#141414]">
                        <div className="flex items-center justify-between px-4 py-2 border-b border-[#2A2A2A] bg-[#1C1C1C]">
                          <span className="font-mono text-[11px] text-[#9E9E99]">{block.label}</span>
                          <button
                            type="button"
                            onClick={() => copyText(key, block.code, "Snippet copied")}
                            className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[#F5F5F3] hover:text-[#D8FF54]"
                          >
                            {copiedKey === key ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            {copiedKey === key ? "Copied" : "Copy"}
                          </button>
                        </div>
                        <pre className="p-4 overflow-x-auto text-xs font-mono text-[#E8E8E2] leading-relaxed">
                          <code>{block.code}</code>
                        </pre>
                      </div>
                    );
                  }
                  if (block.type === "table") {
                    return (
                      <div key={i} className="rounded-xl border border-border bg-surface overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-border bg-surface-elevated/50 text-text-muted">
                              {block.headers.map((h) => (
                                <th key={h} className="py-2.5 px-4 font-semibold whitespace-nowrap">
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border">
                            {block.rows.map((row, ri) => (
                              <tr key={ri}>
                                {row.map((cell, ci) => (
                                  <td
                                    key={ci}
                                    className={cn(
                                      "py-3 px-4 align-top leading-relaxed",
                                      ci === 0 ? "font-mono text-text-primary whitespace-nowrap" : "text-text-muted"
                                    )}
                                  >
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            </div>
          )}

          {/* Previous / Next Footer */}
          <div className="max-w-[780px] flex items-center justify-between gap-4 pt-8 mt-10 border-t border-border">
            {prevItem ? (
              <button
                type="button"
                onClick={() => selectDoc(prevItem.id)}
                className="flex items-center gap-2 text-xs font-semibold text-text-muted hover:text-text-primary transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>{prevItem.title}</span>
              </button>
            ) : (
              <span />
            )}
            {nextItem ? (
              <button
                type="button"
                onClick={() => selectDoc(nextItem.id)}
                className="flex items-center gap-2 text-xs font-semibold text-text-muted hover:text-text-primary transition-colors"
              >
                <span>{nextItem.title}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <span />
            )}
          </div>
        </article>

        {/* Right On-this-page TOC */}
        <aside className="hidden xl:block xl:col-span-2 sticky top-4 space-y-2">
          {headings.length > 0 && (
            <>
              <p className="text-[11px] font-medium text-text-muted">On this page</p>
              <nav className="space-y-1.5 border-l border-border pl-3">
                {headings.map((h) => (
                  <a
                    key={h.id}
                    href={`#${h.id}`}
                    className="block text-xs text-text-muted hover:text-text-primary transition-colors leading-snug"
                  >
                    {h.text}
                  </a>
                ))}
              </nav>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
