"use client";

import React, { useEffect, useState } from "react";
import { Save, Plus, Trash2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/apiFetch";
import { DEFAULT_EARN_CONFIG, type EarnConfig } from "@/lib/controlDefaults";

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function slicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export default function EarnControlPage() {
  const [config, setConfig] = useState<EarnConfig>(DEFAULT_EARN_CONFIG);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<{ data: EarnConfig }>("/api/control/config?scope=earn")
      .then((res) => setConfig({ ...DEFAULT_EARN_CONFIG, ...res.data }))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load earn config."));
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      await apiFetch("/api/control/config?scope=earn", {
        method: "PUT",
        body: JSON.stringify(config),
      });
      toast.success("Earn & rewards config published live");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const slices = config.spinSlices;
  const totalWeight = slices.reduce((sum, s) => sum + Math.max(1, s.weight), 0);

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-[-0.03em]">
            Earn &amp;{" "}
            <span className="font-serif italic font-normal text-brand-lavender">
              rewards
            </span>
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Control coin flip payouts, spin wheel slices, campus tasks, daily caps, and referral tiers.
          </p>
        </div>

        <button
          onClick={save}
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {saving ? "Saving..." : "Publish earn rules"}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {/* Coin Flip & Daily Caps */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Coin flip &amp; watch ads</h2>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={config.coinFlipEnabled}
                onChange={(e) => setConfig({ ...config, coinFlipEnabled: e.target.checked })}
              />
              Coin flip enabled
            </label>
          </div>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <label className="font-medium">Win reward (coins)</label>
              <input
                type="number"
                min={0}
                value={config.coinFlipRewardWin}
                onChange={(e) =>
                  setConfig({ ...config, coinFlipRewardWin: Number(e.target.value) || 0 })
                }
                className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium">Consolation (coins)</label>
              <input
                type="number"
                min={0}
                value={config.coinFlipRewardLose}
                onChange={(e) =>
                  setConfig({ ...config, coinFlipRewardLose: Number(e.target.value) || 0 })
                }
                className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium">Coin flip daily cap</label>
              <input
                type="number"
                min={0}
                value={config.coinFlipDailyCap}
                onChange={(e) =>
                  setConfig({ ...config, coinFlipDailyCap: Number(e.target.value) || 0 })
                }
                className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium">Daily streak bonus</label>
              <input
                type="number"
                min={0}
                value={config.dailyStreakBonusCoins}
                onChange={(e) =>
                  setConfig({ ...config, dailyStreakBonusCoins: Number(e.target.value) || 0 })
                }
                className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium">Watch ads daily cap</label>
              <input
                type="number"
                min={0}
                value={config.watchAdsDailyCap}
                onChange={(e) =>
                  setConfig({ ...config, watchAdsDailyCap: Number(e.target.value) || 0 })
                }
                className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium">Default ad coins</label>
              <input
                type="number"
                min={0}
                value={config.watchAdsDefaultCoins}
                onChange={(e) =>
                  setConfig({ ...config, watchAdsDefaultCoins: Number(e.target.value) || 0 })
                }
                className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2"
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={config.watchAdsEnabled}
              onChange={(e) => setConfig({ ...config, watchAdsEnabled: e.target.checked })}
            />
            Watch &amp; Earn ads enabled
          </label>
        </div>

        {/* Campus Ambassador */}
        <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Campus ambassador &amp; referrals</h2>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={config.campusAmbassadorEnabled}
                onChange={(e) =>
                  setConfig({ ...config, campusAmbassadorEnabled: e.target.checked })
                }
              />
              Task active
            </label>
          </div>
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-medium">Task title</label>
                <input
                  value={config.campusAmbassadorTitle}
                  onChange={(e) =>
                    setConfig({ ...config, campusAmbassadorTitle: e.target.value })
                  }
                  className="w-full rounded-lg border border-border bg-surface-elevated px-3 py-2"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium">Task reward (coins)</label>
                <input
                  type="number"
                  min={0}
                  value={config.campusAmbassadorRewardCoins}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      campusAmbassadorRewardCoins: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="font-medium">Task prompt shown in app</label>
              <textarea
                rows={2}
                value={config.campusAmbassadorPrompt}
                onChange={(e) =>
                  setConfig({ ...config, campusAmbassadorPrompt: e.target.value })
                }
                className="w-full rounded-lg border border-border bg-surface-elevated px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="font-medium">Code prefix</label>
                <input
                  maxLength={8}
                  value={config.referralCodePrefix}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      referralCodePrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""),
                    })
                  }
                  className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium">Inviter coins</label>
                <input
                  type="number"
                  min={0}
                  value={config.referralRewardInviter}
                  onChange={(e) =>
                    setConfig({ ...config, referralRewardInviter: Number(e.target.value) || 0 })
                  }
                  className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium">Invitee coins</label>
                <input
                  type="number"
                  min={0}
                  value={config.referralRewardInvitee}
                  onChange={(e) =>
                    setConfig({ ...config, referralRewardInvitee: Number(e.target.value) || 0 })
                  }
                  className="w-full font-mono rounded-lg border border-border bg-surface-elevated px-3 py-2"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Lucky Spin Wheel Editor + SVG Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 rounded-xl border border-border bg-surface p-6 space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h2 className="font-display text-lg font-bold">Lucky spin wheel slices</h2>
              <p className="text-xs text-text-muted">Weighted odds normalize automatically ({totalWeight} total weight)</p>
            </div>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.spinWheelEnabled}
                  onChange={(e) => setConfig({ ...config, spinWheelEnabled: e.target.checked })}
                />
                Enabled
              </label>
              <button
                type="button"
                onClick={() => {
                  if (slices.length >= 12) return;
                  setConfig({
                    ...config,
                    spinSlices: [
                      ...slices,
                      { label: "10 Coins", coins: 10, weight: 10, colorHex: "#C575F8" },
                    ],
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface-elevated text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Add slice
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {slices.map((slice, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-surface-elevated border border-border"
              >
                <input
                  type="color"
                  value={slice.colorHex}
                  onChange={(e) => {
                    const next = [...slices];
                    next[idx] = { ...slice, colorHex: e.target.value };
                    setConfig({ ...config, spinSlices: next });
                  }}
                  className="col-span-1 h-8 w-full rounded border border-border bg-transparent cursor-pointer"
                />
                <input
                  value={slice.label}
                  onChange={(e) => {
                    const next = [...slices];
                    next[idx] = { ...slice, label: e.target.value };
                    setConfig({ ...config, spinSlices: next });
                  }}
                  placeholder="Label"
                  className="col-span-4 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={slice.coins}
                  onChange={(e) => {
                    const next = [...slices];
                    next[idx] = { ...slice, coins: Number(e.target.value) || 0 };
                    setConfig({ ...config, spinSlices: next });
                  }}
                  title="Coins"
                  className="col-span-3 font-mono rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={slice.weight}
                  onChange={(e) => {
                    const next = [...slices];
                    next[idx] = { ...slice, weight: Math.max(1, Number(e.target.value) || 1) };
                    setConfig({ ...config, spinSlices: next });
                  }}
                  title="Weight"
                  className="col-span-2 font-mono rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs"
                />
                <span className="col-span-1 text-[11px] font-mono text-text-muted text-right">
                  {Math.round((Math.max(1, slice.weight) / totalWeight) * 100)}%
                </span>
                <button
                  type="button"
                  disabled={slices.length <= 2}
                  onClick={() =>
                    setConfig({
                      ...config,
                      spinSlices: slices.filter((_, i) => i !== idx),
                    })
                  }
                  aria-label="Remove slice"
                  className="col-span-1 flex justify-end text-text-muted hover:text-danger disabled:opacity-30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-border bg-surface p-6 flex flex-col items-center justify-center gap-4">
          <p className="text-xs text-text-muted font-medium">Live wheel preview</p>
          <svg viewBox="0 0 220 220" className="w-52 h-52">
            {slices.map((slice, idx) => {
              const step = 360 / slices.length;
              const start = idx * step;
              const end = start + step;
              const mid = start + step / 2;
              const labelPos = polarToCartesian(110, 110, 66, mid);
              const isDark = slice.colorHex.toLowerCase() === "#181818";
              return (
                <g key={idx}>
                  <path
                    d={slicePath(110, 110, 100, start, end)}
                    fill={slice.colorHex}
                    stroke="#141414"
                    strokeWidth="2"
                  />
                  <text
                    x={labelPos.x}
                    y={labelPos.y}
                    fill={isDark ? "#FFFFFF" : "#181818"}
                    fontSize="9"
                    fontWeight="700"
                    textAnchor="middle"
                    dominantBaseline="middle"
                  >
                    {slice.coins > 0 ? `+${slice.coins}` : "0"}
                  </text>
                </g>
              );
            })}
            <circle cx="110" cy="110" r="18" fill="#181818" stroke="#FFFFFF" strokeWidth="2" />
            <text x="110" y="111" fill="#D8FF54" fontSize="8" fontWeight="700" textAnchor="middle" dominantBaseline="middle">
              SPIN
            </text>
          </svg>
        </div>
      </div>

      {/* Referral Tiers */}
      <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Referral tiers ladder</h2>
          <button
            type="button"
            onClick={() => {
              if (config.referralTiers.length >= 6) return;
              setConfig({
                ...config,
                referralTiers: [
                  ...config.referralTiers,
                  { label: "New Tier", minReferrals: 10, bonusCoins: 500, perk: "Priority unlock" },
                ],
              });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface-elevated text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> Add tier
          </button>
        </div>

        <div className="space-y-2">
          {config.referralTiers.map((tier, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-3 rounded-lg bg-surface-elevated border border-border"
            >
              <input
                value={tier.label}
                onChange={(e) => {
                  const next = [...config.referralTiers];
                  next[idx] = { ...tier, label: e.target.value };
                  setConfig({ ...config, referralTiers: next });
                }}
                placeholder="Tier name"
                className="sm:col-span-3 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                min={1}
                value={tier.minReferrals}
                onChange={(e) => {
                  const next = [...config.referralTiers];
                  next[idx] = { ...tier, minReferrals: Math.max(1, Number(e.target.value) || 1) };
                  setConfig({ ...config, referralTiers: next });
                }}
                title="Min referrals"
                className="sm:col-span-2 font-mono rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                min={0}
                value={tier.bonusCoins}
                onChange={(e) => {
                  const next = [...config.referralTiers];
                  next[idx] = { ...tier, bonusCoins: Number(e.target.value) || 0 };
                  setConfig({ ...config, referralTiers: next });
                }}
                title="Bonus coins"
                className="sm:col-span-2 font-mono rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs"
              />
              <input
                value={tier.perk}
                onChange={(e) => {
                  const next = [...config.referralTiers];
                  next[idx] = { ...tier, perk: e.target.value };
                  setConfig({ ...config, referralTiers: next });
                }}
                placeholder="Perk description"
                className="sm:col-span-4 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  setConfig({
                    ...config,
                    referralTiers: config.referralTiers.filter((_, i) => i !== idx),
                  })
                }
                aria-label="Remove tier"
                className="sm:col-span-1 flex justify-end text-text-muted hover:text-danger"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
