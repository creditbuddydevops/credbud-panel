"use client";

import React, { useState } from "react";
import { Copy, Check, ChevronRight, ChevronDown } from "lucide-react";
import { toast } from "sonner";

interface JsonViewerProps {
  data: any;
  initialExpanded?: boolean;
}

export function JsonViewer({ data, initialExpanded = true }: JsonViewerProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    setCopied(true);
    toast.success("JSON copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative rounded-xl border border-border bg-surface-elevated overflow-hidden font-mono text-xs">
      <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-surface text-text-muted">
        <span>Payload</span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1 hover:text-text-primary transition-colors"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-text-primary max-h-96">
        <code>{JSON.stringify(data, null, 2)}</code>
      </pre>
    </div>
  );
}
