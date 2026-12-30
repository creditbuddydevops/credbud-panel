"use client";

import React, { useState } from "react";
import { Copy, Check } from "lucide-react";
import { toast } from "sonner";

interface StackTraceViewerProps {
  stackTrace?: string;
  appPackage?: string;
}

export function StackTraceViewer({
  stackTrace,
  appPackage = "com.credbud",
}: StackTraceViewerProps) {
  const [copied, setCopied] = useState(false);

  if (!stackTrace) {
    return (
      <div className="p-4 text-xs font-mono text-text-muted bg-surface-elevated rounded-xl border border-border">
        No stack trace available for this event.
      </div>
    );
  }

  const lines = stackTrace.split("\n");

  const handleCopy = () => {
    navigator.clipboard.writeText(stackTrace);
    setCopied(true);
    toast.success("Stack trace copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative rounded-xl border border-border bg-surface-elevated overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-surface text-xs font-mono text-text-muted">
        <span>Stack Trace</span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1 hover:text-text-primary transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>

      <div className="p-4 overflow-x-auto text-xs font-mono max-h-96">
        {lines.map((line, index) => {
          const isAppFrame = line.includes(appPackage);
          return (
            <div
              key={index}
              className={`flex items-start py-0.5 ${
                isAppFrame
                  ? "text-primary font-medium bg-primary/5 -mx-4 px-4 rounded"
                  : "text-text-muted/70"
              }`}
            >
              <span className="w-8 select-none text-text-muted/40 shrink-0 text-right pr-3">
                {index + 1}
              </span>
              <span className="break-all">{line}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
