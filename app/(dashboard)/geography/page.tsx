"use client";

import React, { useState } from "react";
import { MapPin, Globe, Activity, ArrowUpRight } from "lucide-react";
import { formatCompactNumber } from "@/lib/utils";

const indianStates = [
  { state: "Maharashtra (Mumbai / Pune)", users: 48200, share: "32.5%", latency: "42ms", errors: "0.4%" },
  { state: "Karnataka (Bengaluru)", users: 34100, share: "23.0%", latency: "38ms", errors: "0.3%" },
  { state: "Delhi NCR", users: 28900, share: "19.5%", latency: "48ms", errors: "0.5%" },
  { state: "Tamil Nadu (Chennai)", users: 16800, share: "11.3%", latency: "52ms", errors: "0.4%" },
  { state: "Telangana (Hyderabad)", users: 12400, share: "8.4%", latency: "45ms", errors: "0.4%" },
  { state: "Gujarat (Ahmedabad)", users: 7890, share: "5.3%", latency: "56ms", errors: "0.6%" },
];

export default function GeographyPage() {
  const [regionMode, setRegionMode] = useState<"india" | "global">("india");

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            Geographic Telemetry & Edge Latency
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Regional user density, localized network performance, and telecom latency hotspots
          </p>
        </div>

        <div className="flex items-center rounded-xl border border-border bg-surface p-1 text-xs">
          <button
            onClick={() => setRegionMode("india")}
            className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
              regionMode === "india" ? "bg-primary text-white" : "text-text-muted hover:text-text-primary"
            }`}
          >
            India (Primary)
          </button>
          <button
            onClick={() => setRegionMode("global")}
            className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
              regionMode === "global" ? "bg-primary text-white" : "text-text-muted hover:text-text-primary"
            }`}
          >
            Global Distribution
          </button>
        </div>
      </div>

      {/* Regional Density Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Visual Map Representation */}
        <div className="lg:col-span-2 p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-4 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-text-primary">
              Regional Active Hotspots
            </h3>
            <p className="text-xs text-text-muted">
              Top metro telemetry nodes routing through Cloudflare & Asia-South1
            </p>
          </div>

          <div className="h-64 rounded-xl bg-surface-elevated border border-border flex items-center justify-center p-6 relative overflow-hidden">
            <div className="space-y-4 w-full max-w-md">
              {indianStates.slice(0, 4).map((item) => (
                <div key={item.state} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-text-primary">{item.state}</span>
                    <span className="font-mono text-primary font-bold">{item.share}</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-border overflow-hidden">
                    <div
                      className="h-full bg-primary rounded-full"
                      style={{ width: item.share }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-text-muted border-t border-border pt-3">
            <span>Primary Cloud Gateway: Mumbai (asia-south1)</span>
            <span className="text-success font-medium">99.8% traffic localized</span>
          </div>
        </div>

        {/* Regional Quick Stats */}
        <div className="space-y-4">
          <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
            <span className="text-xs font-medium text-text-muted">Fastest Region</span>
            <div className="text-lg font-bold font-mono text-text-primary mt-1">
              Bengaluru (38ms)
            </div>
            <span className="text-[11px] text-success mt-1 block">Fiber backbone direct route</span>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
            <span className="text-xs font-medium text-text-muted">Highest Traffic Share</span>
            <div className="text-lg font-bold font-mono text-text-primary mt-1">
              Mumbai (32.5%)
            </div>
            <span className="text-[11px] text-text-muted mt-1 block">48,200 active users</span>
          </div>

          <div className="p-4 rounded-2xl border border-border bg-surface shadow-sm">
            <span className="text-xs font-medium text-text-muted">Latency Hotspot</span>
            <div className="text-lg font-bold font-mono text-warning mt-1">
              Gujarat (56ms)
            </div>
            <span className="text-[11px] text-warning mt-1 block">Higher cellular routing hops</span>
          </div>
        </div>
      </div>

      {/* Top Regions Breakdown Table */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
        <div className="p-4 border-b border-border">
          <h3 className="text-sm font-semibold text-text-primary">
            Regional Telemetry Performance
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-elevated/40 text-text-muted font-medium">
                <th className="py-3 px-4">Region / State</th>
                <th className="py-3 px-4 text-right">User Base</th>
                <th className="py-3 px-4 text-right">Traffic Share</th>
                <th className="py-3 px-4 text-right">Avg Latency</th>
                <th className="py-3 px-4 text-right">Error Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {indianStates.map((st) => (
                <tr key={st.state} className="hover:bg-surface-elevated/50 transition-colors">
                  <td className="py-3 px-4 font-semibold text-text-primary">
                    {st.state}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-text-muted">
                    {st.users.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-primary">
                    {st.share}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-text-muted">
                    {st.latency}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-success">
                    {st.errors}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
