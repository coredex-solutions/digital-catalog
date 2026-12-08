"use client";

// "Write with AI" in the product form: fills the description in English and Arabic from the name,
// category and options. Nothing is saved until the owner saves the form, and Undo puts back what
// was there.

import { useState } from "react";
import { Loader2, Sparkles, Undo2 } from "lucide-react";
import { useCopy } from "../../_lib/i18n";

const en = {
  write: "Write description with AI",
  rewrite: "Rewrite with AI",
  writing: "Writing…",
  undo: "Undo",
  written: "Written by AI in English and Arabic. Read it and change anything that isn't right before you save.",
  needName: "Enter the name first, then AI can write the description.",
  failed: "The AI couldn't write a description right now. Please try again.",
};
const ar: typeof en = {
  write: "اكتب الوصف بالذكاء الاصطناعي",
  rewrite: "أعد الكتابة بالذكاء الاصطناعي",
  writing: "جارٍ الكتابة…",
  undo: "تراجع",
  written: "كتبه الذكاء الاصطناعي بالعربية والإنجليزية. راجعه وصحّح ما يلزم قبل الحفظ.",
  needName: "أدخل الاسم أولاً، ثم يكتب الذكاء الاصطناعي الوصف.",
  failed: "تعذّر على الذكاء الاصطناعي كتابة وصف الآن. يُرجى المحاولة مرة أخرى.",
};

export interface DescribeDraft {
  name_en: string;
  name_ar: string;
  category: string;
  options: string[];
  description_en: string;
  description_ar: string;
}

export function AiDescribeButton({
  slug,
  fetchWithAuth,
  draft,
  disabled,
  onWrite,
}: {
  slug: string;
  fetchWithAuth: (url: string, init?: RequestInit) => Promise<Response>;
  draft: DescribeDraft;
  disabled?: boolean;
  onWrite: (description: { description_en: string; description_ar: string }) => void;
}) {
  const t = useCopy({ en, ar });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);
  const [previous, setPrevious] = useState<{ description_en: string; description_ar: string } | null>(null);
  const hasEn = draft.description_en.trim().length > 0;
  const hasAr = draft.description_ar.trim().length > 0;
  // With both written, the AI rewrites both; with one, it writes the other from it
  const rewriting = hasEn && hasAr;

  const write = async () => {
    if (!draft.name_en.trim() && !draft.name_ar.trim()) {
      setNote({ text: t.needName, error: true });
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const res = await fetchWithAuth(`/api/c/${slug}/admin/items/describe/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ item: rewriting ? { ...draft, description_en: "", description_ar: "" } : draft }),
      });
      const data = await res.json().catch(() => null);
      const written = data?.description;
      if (!res.ok || !written) {
        setNote({ text: data?.error || t.failed, error: true });
        return;
      }
      setPrevious({ description_en: draft.description_en, description_ar: draft.description_ar });
      onWrite({
        description_en: rewriting || !hasEn ? written.description_en || draft.description_en : draft.description_en,
        description_ar: rewriting || !hasAr ? written.description_ar || draft.description_ar : draft.description_ar,
      });
      setNote({ text: t.written });
    } catch {
      setNote({ text: t.failed, error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={write}
          disabled={busy || disabled}
          className="inline-flex min-h-11 items-center gap-2 rounded-control border border-ui-primary bg-ui-subtle px-4 text-sm font-semibold text-ui-heading hover:bg-ui-surface disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
          {busy ? t.writing : rewriting ? t.rewrite : t.write}
        </button>
        {previous && !busy && (
          <button
            type="button"
            onClick={() => {
              onWrite(previous);
              setPrevious(null);
              setNote(null);
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-3 text-sm font-semibold text-ui-muted hover:bg-ui-subtle hover:text-ui-ink"
          >
            <Undo2 className="h-4 w-4" aria-hidden />
            {t.undo}
          </button>
        )}
      </div>
      {note && (
        <p role={note.error ? "alert" : "status"} className={`text-xs ${note.error ? "text-ui-danger" : "text-ui-muted"}`}>
          {note.text}
        </p>
      )}
    </div>
  );
}
