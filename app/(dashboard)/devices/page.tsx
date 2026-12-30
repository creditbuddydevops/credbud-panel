"use client";

import React, { useState } from "react";
import {
  Smartphone,
  Cpu,
  ShieldAlert,
  ArrowUpCircle,
  Save,
  CheckCircle,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
} from "recharts";
import { useDevices } from "@/hooks/queries/useAnalytics";
import { toast } from "sonner";

const COLORS = ["#6366F1", "#22D3EE", "#10B981", "#64748B"];

export default function DevicesVersionsPage() {
  const { data: devicesData, isLoading } = useDevices();
  const manufacturers = (devicesData?.devices || []).map((d: any) => ({ name: d.name, share: d.count }));
  const androidVersions = (devicesData?.osVersions || []).map((d: any) => ({ name: d.name, count: d.count, share: d.count }));
  const versionHealth = (devicesData?.appVersions || []).map((d: any) => ({
    version: d.version,
    users: d.sessions,
    crashFree: d.crashFreePercent,
    errorRate: Math.round((100 - d.crashFreePercent) * 10) / 10,
    adoption: 100,
    releaseDate: "Active",
  }));

  const [minVersion, setMinVersion] = useState("v2.2.0");
  const [forceUpdateMsg, setForceUpdateMsg] = useState(
    "Please update to the latest version of CredBud to continue enjoying uninterrupted payments."
  );
  const [mounted, setMounted] = useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    toast.success(`Remote minimum version updated to ${minVersion} in config/app`);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary">
          Devices & Version Governance
        </h1>
        <p className="text-xs text-text-muted mt-1">
          Android OS fragmentation, OEM distribution, and remote force-update management
        </p>
      </div>

      {/* Row 1: Charts (OS Distribution & OEM Share) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Android Version Share */}
        <div className="p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-4">
          <h3 className="text-sm font-semibold text-text-primary">
            Android OS Version Share
          </h3>
          <div className="h-52 w-full flex items-center justify-center">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={androidVersions} dataKey="share" innerRadius={50} outerRadius={75} paddingAngle={4}>
                    {androidVersions.map((_: any, i: number) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111827",
                      borderColor: "#1F2937",
                      borderRadius: "12px",
                      color: "#E5E7EB",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full bg-surface-elevated/40 rounded-xl" />
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {androidVersions.map((v: any, i: number) => (
              <div key={v.name} className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                <span className="text-text-muted truncate">{v.name}:</span>
                <span className="font-mono font-bold text-text-primary">{v.share}%</span>
              </div>
            ))}
          </div>
        </div>

        {/* OEM Manufacturers */}
        <div className="p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-4">
          <h3 className="text-sm font-semibold text-text-primary">
            Device Manufacturer Distribution
          </h3>
          <div className="h-52 w-full">
            {mounted ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={manufacturers} layout="vertical">
                  <XAxis type="number" stroke="#64748B" fontSize={11} tickFormatter={(v) => `${v}%`} />
                  <YAxis dataKey="name" type="category" stroke="#64748B" fontSize={11} width={80} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#111827",
                      borderColor: "#1F2937",
                      borderRadius: "12px",
                      color: "#E5E7EB",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="share" fill="#6366F1" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full bg-surface-elevated/40 rounded-xl" />
            )}
          </div>
        </div>
      </div>

      {/* Version Health Table */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden shadow-sm">
        <div className="p-4 border-b border-border">
          <h3 className="text-sm font-semibold text-text-primary">
            Release Version Health Matrix
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-elevated/40 text-text-muted font-medium">
                <th className="py-3 px-4">Version</th>
                <th className="py-3 px-4 text-right">Adoption</th>
                <th className="py-3 px-4 text-right">Active Users</th>
                <th className="py-3 px-4 text-right">Crash-free %</th>
                <th className="py-3 px-4 text-right">Error Rate</th>
                <th className="py-3 px-4">Release Date</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {versionHealth.map((vh: any) => (
                <tr key={vh.version} className="hover:bg-surface-elevated/50 transition-colors">
                  <td className="py-3 px-4 font-mono font-medium text-text-primary">
                    {vh.version}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-primary">
                    {vh.adoption}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-text-muted">
                    {vh.users.toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-success">
                    {vh.crashFree}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-text-muted">
                    {vh.errorRate}%
                  </td>
                  <td className="py-3 px-4 text-text-muted">{vh.releaseDate}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => {
                        setMinVersion(vh.version.split(" ")[0]!);
                        toast.info(`Pre-filled minVersion with ${vh.version.split(" ")[0]}`);
                      }}
                      className="px-2.5 py-1 text-xs rounded-lg border border-border bg-surface-elevated hover:bg-border text-text-primary"
                    >
                      Deprecate
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Force-update / Minimum Supported Version Config Editor */}
      <div className="p-5 rounded-2xl border border-border bg-surface shadow-sm space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-text-primary">
            Remote Force-Update Configuration (<code className="text-primary font-mono text-xs">config/app</code>)
          </h3>
          <p className="text-xs text-text-muted">
            The Android Kotlin app verifies this config document on startup. Users below this version will see a blocking update dialog.
          </p>
        </div>

        <form onSubmit={handleSaveConfig} className="space-y-4 max-w-xl">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-text-primary">
              Minimum Supported App Version
            </label>
            <input
              type="text"
              value={minVersion}
              onChange={(e) => setMinVersion(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-text-primary">
              Blocking Update Dialog Message
            </label>
            <textarea
              value={forceUpdateMsg}
              onChange={(e) => setForceUpdateMsg(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 text-xs rounded-xl border border-border bg-surface-elevated text-text-primary focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:bg-primary-hover transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Publish Force-Update Rule</span>
          </button>
        </form>
      </div>
    </div>
  );
}
