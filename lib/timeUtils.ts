import { subMinutes, subHours, subDays } from "date-fns";

export interface ParsedTimeRange {
  from: Date;
  to: Date;
  previousFrom: Date;
  previousTo: Date;
  bucket: "minute" | "hour" | "day";
  timezone: string;
}

export function parseTimeRange(
  range: string = "24h",
  customFrom?: string,
  customTo?: string,
  timezone: string = "Asia/Kolkata"
): ParsedTimeRange {
  const now = new Date();
  let from = subHours(now, 24);
  let to = now;
  let bucket: "minute" | "hour" | "day" = "hour";

  switch (range) {
    case "15m":
      from = subMinutes(now, 15);
      bucket = "minute";
      break;
    case "1h":
      from = subHours(now, 1);
      bucket = "minute";
      break;
    case "24h":
      from = subHours(now, 24);
      bucket = "hour";
      break;
    case "7d":
      from = subDays(now, 7);
      bucket = "day";
      break;
    case "30d":
      from = subDays(now, 30);
      bucket = "day";
      break;
    case "custom":
      if (customFrom) from = new Date(customFrom);
      if (customTo) to = new Date(customTo);
      const diffHours = (to.getTime() - from.getTime()) / (1000 * 60 * 60);
      bucket = diffHours <= 2 ? "minute" : diffHours <= 48 ? "hour" : "day";
      break;
  }

  // Previous period for trend calculations
  const durationMs = to.getTime() - from.getTime();
  const previousTo = new Date(from.getTime());
  const previousFrom = new Date(previousTo.getTime() - durationMs);

  return {
    from,
    to,
    previousFrom,
    previousTo,
    bucket,
    timezone,
  };
}

export function timestampToISO(timestamp: any): string {
  if (!timestamp) return new Date().toISOString();
  if (typeof timestamp.toDate === "function") {
    return timestamp.toDate().toISOString();
  }
  if (timestamp instanceof Date) {
    return timestamp.toISOString();
  }
  if (typeof timestamp === "string") {
    return timestamp;
  }
  if (timestamp._seconds) {
    return new Date(timestamp._seconds * 1000).toISOString();
  }
  return new Date().toISOString();
}
