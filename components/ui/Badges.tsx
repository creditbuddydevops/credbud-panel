import React from "react";
import { cn, getSeverityBadgeStyles, getHttpStatusStyles } from "@/lib/utils";
import { Severity, IssueStatus } from "@/types";
import { ArrowUp, ArrowDown } from "lucide-react";

export function SeverityBadge({ severity }: { severity: Severity }) {
  const styles = getSeverityBadgeStyles(severity);
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-medium border",
        styles.bg,
        styles.text,
        styles.border
      )}
    >
      {severity}
    </span>
  );
}

export function StatusBadge({ status }: { status: IssueStatus | string }) {
  const normalized = String(status || "").toLowerCase();
  let color = "bg-text-muted/15 text-text-muted border-text-muted/30";
  if (normalized === "unresolved" || normalized === "regressed" || normalized === "failing") {
    color = "bg-danger/15 text-danger border-danger/30";
  } else if (normalized === "investigating" || normalized === "degraded") {
    color = "bg-warning/15 text-warning border-warning/30";
  } else if (normalized === "resolved" || normalized === "healthy" || normalized === "active") {
    color = "bg-success/15 text-success border-success/30";
  } else if (normalized === "ignored") {
    color = "bg-text-muted/15 text-text-muted border-text-muted/30";
  }

  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border capitalize",
        color
      )}
    >
      {status}
    </span>
  );
}

export function HttpStatusChip({ code }: { code: number }) {
  const { bg, text } = getHttpStatusStyles(code);
  return (
    <span
      className={cn(
        "inline-flex items-center px-1.5 py-0.5 rounded text-xs font-mono font-semibold",
        bg,
        text
      )}
    >
      {code}
    </span>
  );
}

export function MethodBadge({ method }: { method: string }) {
  let color = "text-text-muted bg-text-muted/10";
  if (method === "GET") color = "text-success bg-success/15";
  if (method === "POST") color = "text-info bg-info/15";
  if (method === "PUT") color = "text-warning bg-warning/15";
  if (method === "DELETE") color = "text-danger bg-danger/15";

  return (
    <span
      className={cn(
        "inline-flex items-center px-1.5 py-0.5 rounded text-xs font-mono font-bold uppercase",
        color
      )}
    >
      {method}
    </span>
  );
}

export function TrendPill({
  value,
  invert = false,
}: {
  value: number;
  invert?: boolean;
}) {
  const isPositive = value >= 0;
  // If inverted (e.g. For errors/failure rates, positive is bad)
  const isGood = invert ? !isPositive : isPositive;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-xs font-medium",
        isGood ? "bg-success/15 text-success" : "bg-danger/15 text-danger"
      )}
    >
      {isPositive ? (
        <ArrowUp className="w-3 h-3" />
      ) : (
        <ArrowDown className="w-3 h-3" />
      )}
      {Math.abs(value)}%
    </span>
  );
}
