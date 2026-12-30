"use client";

import React, { useEffect, useState } from "react";
import { Plus, Trash2, BookOpen, AlertCircle, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/apiFetch";
import { MediaPickerModal } from "@/components/media/MediaPickerModal";

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface LearnModule {
  id: string;
  title: string;
  category: "Credit" | "Budgeting" | "UPI & Safety" | "Emergency" | "Investing" | "Taxes";
  summary: string;
  bodyMarkdown: string;
  durationMin: number;
  rewardCoins: number;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  coverUrl: string;
  order: number;
  published: boolean;
  questions: QuizQuestion[];
}

const EMPTY_MODULE: Omit<LearnModule, "id"> = {
  title: "",
  category: "Credit",
  summary: "",
  bodyMarkdown: "",
  durationMin: 3,
  rewardCoins: 25,
  difficulty: "Beginner",
  coverUrl: "",
  order: 1,
  published: true,
  questions: [],
};

export default function LearnControlPage() {
  const [modules, setModules] = useState<LearnModule[]>([]);
  const [draft, setDraft] = useState<Omit<LearnModule, "id">>(EMPTY_MODULE);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

  const load = async () => {
    setError("");
    try {
      const res = await apiFetch<{ data: LearnModule[] }>("/api/control/learn");
      setModules(res.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load academy modules.");
    }
  };

  useEffect(() => {
    load();
  }, []);

  const addQuestion = () => {
    setDraft((prev) => ({
      ...prev,
      questions: [
        ...prev.questions,
        {
          question: "",
          options: ["Option A", "Option B", "Option C", "Option D"],
          correctIndex: 0,
          explanation: "",
        },
      ],
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await apiFetch(`/api/control/learn/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(draft),
        });
        toast.success("Lesson updated");
      } else {
        await apiFetch("/api/control/learn", {
          method: "POST",
          body: JSON.stringify(draft),
        });
        toast.success("Lesson published to Learn tab");
      }
      setDraft({ ...EMPTY_MODULE, order: modules.length + 2 });
      setEditingId(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (mod: LearnModule) => {
    try {
      await apiFetch(`/api/control/learn/${mod.id}`, {
        method: "PATCH",
        body: JSON.stringify({ published: !mod.published }),
      });
      setModules((prev) =>
        prev.map((m) => (m.id === mod.id ? { ...m, published: !m.published } : m))
      );
      toast.success(!mod.published ? "Module published" : "Moved to draft");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    }
  };

  const remove = async (id: string) => {
    try {
      await apiFetch(`/api/control/learn/${id}`, { method: "DELETE" });
      setModules((prev) => prev.filter((m) => m.id !== id));
      toast.success("Module deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-[-0.03em]">
          Learn{" "}
          <span className="font-serif italic font-normal text-brand-lavender">
            academy
          </span>
        </h1>
        <p className="text-sm text-text-muted mt-1">
          Write lessons, attach multi-choice quizzes, set coin rewards, and publish straight to Android.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl border border-danger/40 bg-danger/10 text-danger text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p>{error}</p>
        </div>
      )}

      {/* Module Editor */}
      <form onSubmit={handleSave} className="rounded-xl border border-border bg-surface p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">
            {editingId ? "Edit lesson module" : "Create lesson module"}
          </h2>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={draft.published}
              onChange={(e) => setDraft({ ...draft, published: e.target.checked })}
            />
            Published live
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-medium">Lesson title</label>
            <input
              required
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder="How CIBIL score actually moves"
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Category</label>
            <select
              value={draft.category}
              onChange={(e) => setDraft({ ...draft, category: e.target.value as LearnModule["category"] })}
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            >
              <option>Credit</option>
              <option>Budgeting</option>
              <option>UPI &amp; Safety</option>
              <option>Emergency</option>
              <option>Investing</option>
              <option>Taxes</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Difficulty</label>
            <select
              value={draft.difficulty}
              onChange={(e) =>
                setDraft({ ...draft, difficulty: e.target.value as LearnModule["difficulty"] })
              }
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            >
              <option>Beginner</option>
              <option>Intermediate</option>
              <option>Advanced</option>
            </select>
          </div>

          <div className="sm:col-span-4 space-y-1.5">
            <label className="text-xs font-medium">Summary</label>
            <input
              required
              value={draft.summary}
              onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
              placeholder="One-line overview shown on the Learn card."
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4 space-y-1.5">
            <label className="text-xs font-medium">Lesson body (plain text or markdown)</label>
            <textarea
              required
              rows={5}
              value={draft.bodyMarkdown}
              onChange={(e) => setDraft({ ...draft, bodyMarkdown: e.target.value })}
              placeholder="Explain payment history, credit utilization under 30%, and avoiding hard inquiries..."
              className="w-full rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium">Minutes</label>
            <input
              type="number"
              min={1}
              max={120}
              value={draft.durationMin}
              onChange={(e) => setDraft({ ...draft, durationMin: Number(e.target.value) || 3 })}
              className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Quiz coin reward</label>
            <input
              type="number"
              min={0}
              max={1000}
              value={draft.rewardCoins}
              onChange={(e) => setDraft({ ...draft, rewardCoins: Number(e.target.value) || 0 })}
              className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Sort order</label>
            <input
              type="number"
              min={0}
              max={999}
              value={draft.order}
              onChange={(e) => setDraft({ ...draft, order: Number(e.target.value) || 0 })}
              className="w-full font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium">Cover image (R2)</label>
            <div className="flex gap-2">
              <input
                value={draft.coverUrl}
                onChange={(e) => setDraft({ ...draft, coverUrl: e.target.value })}
                placeholder="https://..."
                className="min-w-0 flex-1 font-mono rounded-xl border border-border bg-surface-elevated px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-border bg-surface-elevated hover:border-brand-lime text-xs font-semibold shrink-0"
                title="Upload or pick cover from R2"
              >
                <ImageIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Quiz builder */}
        <div className="pt-4 border-t border-border space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold">Quiz questions ({draft.questions.length})</h3>
            <button
              type="button"
              onClick={addQuestion}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface-elevated text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> Add question
            </button>
          </div>

          {draft.questions.map((q, qIdx) => (
            <div
              key={qIdx}
              className="rounded-xl border border-border bg-surface-elevated p-4 space-y-3"
            >
              <div className="flex items-center gap-2">
                <input
                  required
                  value={q.question}
                  onChange={(e) => {
                    const next = [...draft.questions];
                    next[qIdx] = { ...q, question: e.target.value };
                    setDraft({ ...draft, questions: next });
                  }}
                  placeholder={`Question ${qIdx + 1}`}
                  className="flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      questions: draft.questions.filter((_, i) => i !== qIdx),
                    })
                  }
                  aria-label="Remove question"
                  className="p-2 text-text-muted hover:text-danger"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {q.options.map((opt, optIdx) => (
                  <div key={optIdx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`correct-${qIdx}`}
                      checked={q.correctIndex === optIdx}
                      onChange={() => {
                        const next = [...draft.questions];
                        next[qIdx] = { ...q, correctIndex: optIdx };
                        setDraft({ ...draft, questions: next });
                      }}
                      title="Mark correct answer"
                    />
                    <input
                      required
                      value={opt}
                      onChange={(e) => {
                        const next = [...draft.questions];
                        const opts = [...q.options];
                        opts[optIdx] = e.target.value;
                        next[qIdx] = { ...q, options: opts };
                        setDraft({ ...draft, questions: next });
                      }}
                      className="flex-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
              <input
                value={q.explanation}
                onChange={(e) => {
                  const next = [...draft.questions];
                  next[qIdx] = { ...q, explanation: e.target.value };
                  setDraft({ ...draft, questions: next });
                }}
                placeholder="Explanation shown after answering (optional)"
                className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-xs"
              />
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2">
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setDraft(EMPTY_MODULE);
              }}
              className="px-4 py-2 rounded-xl border border-border text-xs font-semibold"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50"
          >
            <BookOpen className="w-4 h-4" />
            {saving ? "Saving..." : editingId ? "Update module" : "Save module"}
          </button>
        </div>
      </form>

      {/* Module list */}
      <div className="rounded-xl border border-border bg-surface p-6 space-y-4">
        <h2 className="font-display text-lg font-bold">Academy modules ({modules.length})</h2>
        {!modules.length ? (
          <p className="text-xs text-text-muted p-4 rounded-xl bg-surface-elevated border border-border">
            No remote modules yet. Built-in lessons show until you publish modules here.
          </p>
        ) : (
          <div className="space-y-2.5">
            {modules.map((mod) => (
              <div
                key={mod.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-surface-elevated border border-border"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs text-text-muted">#{mod.order}</span>
                    <span className="font-display text-sm font-bold">{mod.title}</span>
                    <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-surface border border-border text-text-muted">
                      {mod.category}
                    </span>
                    <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-surface border border-border text-text-muted">
                      {mod.questions?.length || 0} Qs &bull; +{mod.rewardCoins} coins
                    </span>
                  </div>
                  <p className="text-xs text-text-muted truncate max-w-xl">{mod.summary}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => togglePublish(mod)}
                    className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-semibold border ${
                      mod.published
                        ? "bg-success/15 text-success border-success/30"
                        : "bg-surface text-text-muted border-border"
                    }`}
                  >
                    {mod.published ? "Published" : "Draft"}
                  </button>
                  <button
                    onClick={() => {
                      const { id: _id, ...rest } = mod;
                      setEditingId(mod.id);
                      setDraft({ ...EMPTY_MODULE, ...rest, questions: rest.questions || [] });
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="px-2.5 py-1 rounded-lg border border-border text-xs font-medium hover:bg-surface"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => remove(mod.id)}
                    aria-label="Delete module"
                    className="p-1.5 rounded-lg border border-border text-text-muted hover:text-danger"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <MediaPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        defaultFolder="learn"
        defaultPresetId="banner_16_9"
        acceptKinds={["image"]}
        title="Lesson cover image (R2)"
        onSelect={(asset) => setDraft((d) => ({ ...d, coverUrl: asset.url }))}
      />
    </div>
  );
}
