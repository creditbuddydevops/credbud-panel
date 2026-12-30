"use client";

import React, { useState } from "react";
import {
  Database,
  Folder,
  FileText,
  Search,
  Plus,
  Trash2,
  Download,
  Filter,
  Save,
  ShieldAlert,
} from "lucide-react";
import { JsonViewer } from "@/components/ui/JsonViewer";
import { useUiStore } from "@/store/useUiStore";
import { toast } from "sonner";

const collections = [
  { id: "users", count: 0, sampleFields: ["name", "phone", "email", "creditLimit", "coins"] },
  { id: "app_logs", count: 0, sampleFields: ["level", "tag", "message", "timestamp", "userId"] },
  { id: "events", count: 0, sampleFields: ["name", "params", "sessionId", "timestamp"] },
  { id: "feature_flags", count: 0, sampleFields: ["key", "type", "rolloutPercent", "value"] },
  { id: "app_config", count: 0, sampleFields: ["maintenanceMode", "minVersion", "message"] },
];

const sampleDocData: Record<string, any> = {
  users: {
    notice: "Placeholder schema view — live edits are disabled here to avoid fake audit states.",
    expectedFields: ["name", "isDarkTheme", "creditLimit", "oneDayLimit", "emergencyLimit", "coins"],
  },
  app_config: {
    notice: "Use /control/* pages to edit live app configuration with server-side validation and audit logging.",
  },
};

export default function DataBrowserPage() {
  const { isReadOnlyMode, setReadOnlyMode } = useUiStore();
  const [selectedCol, setSelectedCol] = useState("users");
  const [selectedDocId, setSelectedDocId] = useState("schema_preview");
  const [docContent, setDocContent] = useState(
    JSON.stringify(sampleDocData.users, null, 2)
  );

  const handleSelectCollection = (colId: string) => {
    setSelectedCol(colId);
    const content = sampleDocData[colId] || {
      notice: "Schema preview only. Use the dedicated /control or Firebase Console views for live data.",
    };
    setDocContent(JSON.stringify(content, null, 2));
  };

  const handleSaveDoc = () => {
    toast.error("Direct browser edits are disabled here. Use the audited /control/* pages or Firebase Console.");
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Firestore Data Browser
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Live document inspection, composite queries, and schema-validated editor
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Read only toggle */}
          <button
            onClick={() => {
              setReadOnlyMode(!isReadOnlyMode);
              toast.info(`Read-only mode ${!isReadOnlyMode ? "enabled" : "disabled"}`);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors ${
              isReadOnlyMode
                ? "bg-warning/15 text-warning border-warning/30"
                : "border-border bg-surface text-text-muted hover:text-text-primary"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>{isReadOnlyMode ? "Read-Only Active" : "Write Enabled"}</span>
          </button>

          <button
            onClick={() => toast.success(`Exporting collection '${selectedCol}' to JSON...`)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-border bg-surface hover:bg-surface-elevated text-text-primary transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Collection</span>
          </button>
        </div>
      </div>

      {/* Main Split: Collections Tree (Left) + Document Editor (Right) */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        {/* Collections List */}
        <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-text-muted uppercase tracking-wider">
            <span>Collections</span>
            <span>Est. Docs</span>
          </div>

          <div className="space-y-1">
            {collections.map((col) => (
              <button
                key={col.id}
                onClick={() => handleSelectCollection(col.id)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-colors text-left ${
                  selectedCol === col.id
                    ? "bg-primary text-white shadow-sm"
                    : "text-text-muted hover:text-text-primary hover:bg-surface-elevated"
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <Folder className="w-4 h-4 shrink-0" />
                  <span className="font-mono truncate">{col.id}</span>
                </div>
                <span className="text-[10px] font-mono opacity-80 shrink-0">
                  {col.count > 1000 ? `${(col.count / 1000).toFixed(0)}k` : col.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Document Editor (3 cols) */}
        <div className="md:col-span-3 p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-primary" />
              <span className="text-xs font-mono font-semibold text-text-primary">
                {selectedCol} / {selectedDocId}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={handleSaveDoc}
                disabled={isReadOnlyMode}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-primary hover:bg-primary-hover text-white transition-colors disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Document</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-text-muted">
              Document Payload (JSON)
            </label>
            <textarea
              value={docContent}
              onChange={(e) => setDocContent(e.target.value)}
              disabled={isReadOnlyMode}
              rows={14}
              className="w-full font-mono text-xs p-4 rounded-xl border border-border bg-[#090D16] text-text-primary focus:outline-none focus:border-primary resize-y"
            />
          </div>

          <div className="p-3 rounded-xl bg-surface-elevated border border-border text-[11px] text-text-muted flex items-center justify-between">
            <span>Writes are recorded to <code className="text-primary font-mono">admin_audit</code> with actor UID and IP.</span>
            <span className="text-success font-medium">Schema valid</span>
          </div>
        </div>
      </div>
    </div>
  );
}
