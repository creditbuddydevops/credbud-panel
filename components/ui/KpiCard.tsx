"use client";

import React, { useMemo } from "react";
import { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { TrendPill } from "./Badges";

interface KpiCardProps {
  title: string;
  value: string | number;
  icon: LucideIcon;
  iconColor: string;
  iconBg: string;
  trend?: number;
  invertTrend?: boolean;
  sparklineData?: number[];
  sparklineColor?: string;
  livePulse?: boolean;
  subtitle?: string;
}

export function KpiCard({
  title,
  value,
  icon: Icon,
  iconColor,
  iconBg,
  trend,
  invertTrend,
  sparklineData = [10, 15, 12, 18, 20, 24, 22],
  sparklineColor = "#6366F1",
  livePulse,
  subtitle,
}: KpiCardProps) {
  // Ultra-fast SVG path calculation (zero resize observer overhead, 0ms lag)
  const svgPath = useMemo(() => {
    if (!sparklineData || sparklineData.length < 2) return "";
    const min = Math.min(...sparklineData);
    const max = Math.max(...sparklineData);
    const range = max - min || 1;
    const width = 80;
    const height = 36;
    const step = width / (sparklineData.length - 1);

    const points = sparklineData.map((val, idx) => {
      const x = idx * step;
      const y = height - ((val - min) / range) * (height - 6) - 3;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });

    return `M ${points.join(" L ")}`;
  }, [sparklineData]);

  const fillPath = useMemo(() => {
    if (!svgPath) return "";
    return `${svgPath} L 80,36 L 0,36 Z`;
  }, [svgPath]);

  return (
    <div className="group relative rounded-2xl border border-border bg-surface p-4 shadow-sm transition-colors duration-150 hover:border-primary/40 flex flex-col justify-between overflow-hidden">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "w-10 h-10 rounded-xl flex items-center justify-center relative shrink-0",
              iconBg,
              iconColor
            )}
          >
            <Icon className="w-5 h-5" />
            {livePulse && (
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-success"></span>
              </span>
            )}
          </div>
          <div>
            <span className="text-xs font-medium text-text-muted">{title}</span>
            {subtitle && (
              <p className="text-[11px] text-text-muted/70">{subtitle}</p>
            )}
          </div>
        </div>
        {trend !== undefined && (
          <TrendPill value={trend} invert={invertTrend} />
        )}
      </div>

      <div className="mt-4 flex items-end justify-between">
        <div className="text-[26px] font-semibold tracking-tight text-text-primary">
          {value}
        </div>
        {svgPath && (
          <div className="w-20 h-9 opacity-80 group-hover:opacity-100 transition-opacity shrink-0">
            <svg
              viewBox="0 0 80 36"
              className="w-full h-full overflow-visible"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id={`grad-${title.replace(/\s+/g, "")}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={sparklineColor} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={sparklineColor} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <path
                d={fillPath}
                fill={`url(#grad-${title.replace(/\s+/g, "")})`}
              />
              <path
                d={svgPath}
                fill="none"
                stroke={sparklineColor}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}
