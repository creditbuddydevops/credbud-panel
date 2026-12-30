import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { formatDistanceToNow, format } from "date-fns";
import { Severity } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCompactNumber(number: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    compactDisplay: "short",
    maximumFractionDigits: 1,
  }).format(number);
}

export function formatRelativeTime(dateString: string): string {
  try {
    const date = new Date(dateString);
    return formatDistanceToNow(date, { addSuffix: true });
  } catch {
    return dateString;
  }
}

export function formatTimestamp(dateString: string): string {
  try {
    return format(new Date(dateString), "MMM dd, yyyy HH:mm:ss");
  } catch {
    return dateString;
  }
}

export function getSeverityBadgeStyles(severity: Severity): {
  bg: string;
  text: string;
  border: string;
} {
  switch (severity) {
    case "FATAL":
      return {
        bg: "bg-fatal/15",
        text: "text-fatal",
        border: "border-fatal/30",
      };
    case "ERROR":
      return {
        bg: "bg-danger/15",
        text: "text-danger",
        border: "border-danger/30",
      };
    case "WARN":
      return {
        bg: "bg-warning/15",
        text: "text-warning",
        border: "border-warning/30",
      };
    case "INFO":
      return {
        bg: "bg-info/15",
        text: "text-info",
        border: "border-info/30",
      };
    case "DEBUG":
    default:
      return {
        bg: "bg-text-muted/15",
        text: "text-text-muted",
        border: "border-text-muted/30",
      };
  }
}

export function getHttpStatusStyles(code: number): {
  bg: string;
  text: string;
} {
  if (code >= 200 && code < 300) return { bg: "bg-success/15", text: "text-success" };
  if (code >= 300 && code < 400) return { bg: "bg-info/15", text: "text-info" };
  if (code >= 400 && code < 500) return { bg: "bg-warning/15", text: "text-warning" };
  if (code >= 500) return { bg: "bg-danger/15", text: "text-danger" };
  return { bg: "bg-text-muted/15", text: "text-text-muted" };
}
