"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FIELD_TYPES, type IntakeField } from "@/lib/clientService";
import { saveIntakeForm } from "../client-service/actions";

const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";
const newId = () => Math.random().toString(36).slice(2, 10);

// Build an intake form: its title, intro, questions (with type, required
// and dropdown choices) and whether clients see it.
export function IntakeFormEditor({
  form,
}: {
  form: { id: string; title: string; description: string; active: boolean; fields: IntakeField[] };
}) {
  const router = useRouter();
  const [title, setTitle] = useState(form.title);
  const [description, setDescription] = useState(form.description);
  const [active, setActive] = useState(form.active);
  const [fields, setFields] = useState<IntakeField[]>(form.fields);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const change = (i: number, patch: Partial<IntakeField>) => {
    setFields((fs) => fs.map((f, j) => (j === i ? { ...f, ...patch } : f)));
    setMsg(null);
  };
  const move = (i: number, by: number) =>
    setFields((fs) => {
      const j = i + by;
      if (j < 0 || j >= fs.length) return fs;
      const next = [...fs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const save = () =>
    start(async () => {
      const r = await saveIntakeForm({ id: form.id, title, description, active, fields });
      if ("error" in r && r.error) setMsg({ ok: false, text: r.error });
      else {
        setMsg({ ok: true, text: "Saved." });
        router.refresh();
      }
    });

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Form title" className={`${INPUT} font-semibold`} />
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={2}
        placeholder="A short intro clients see at the top"
        className={INPUT}
      />
      <label className="flex items-center gap-2 text-sm text-ink">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
        Clients can see and fill in this form (it shows on their setup page)
      </label>

      <ol className="flex flex-col gap-2">
        {fields.map((f, i) => (
          <li key={f.id} className="rounded-lg border border-border-soft bg-bg p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-ink-faint">{i + 1}.</span>
              <input
                value={f.label}
                onChange={(e) => change(i, { label: e.target.value })}
                placeholder="Question"
                className={`${INPUT} min-w-[200px] flex-1 bg-surface`}
              />
              <select value={f.type} onChange={(e) => change(i, { type: e.target.value as IntakeField["type"] })} className={`${INPUT} bg-surface`}>
                {FIELD_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1 text-xs text-ink-soft">
                <input type="checkbox" checked={f.required} onChange={(e) => change(i, { required: e.target.checked })} />
                Required
              </label>
              <div className="ml-auto flex items-center gap-1 text-xs">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up" className="px-1 text-ink-soft disabled:opacity-30">
                  &uarr;
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === fields.length - 1}
                  aria-label="Move down"
                  className="px-1 text-ink-soft disabled:opacity-30"
                >
                  &darr;
                </button>
                <button type="button" onClick={() => setFields((fs) => fs.filter((_, j) => j !== i))} className="px-1 font-semibold text-danger">
                  Remove
                </button>
              </div>
            </div>
            <input
              value={f.help ?? ""}
              onChange={(e) => change(i, { help: e.target.value })}
              placeholder="Help text (optional)"
              className={`${INPUT} mt-2 w-full bg-surface text-xs`}
            />
            {f.type === "select" && (
              <textarea
                value={(f.options ?? []).join("\n")}
                onChange={(e) => change(i, { options: e.target.value.split("\n") })}
                rows={3}
                placeholder="Choices, one per line"
                className={`${INPUT} mt-2 w-full bg-surface text-xs`}
              />
            )}
          </li>
        ))}
      </ol>
      <div>
        <button
          type="button"
          onClick={() => setFields((fs) => [...fs, { id: newId(), label: "", type: "short", required: false, options: [] }])}
          className="rounded-lg border border-dashed border-border px-3 py-1.5 text-sm font-semibold text-ink-soft hover:text-ink"
        >
          + Add a question
        </button>
      </div>
      <div className="flex items-center gap-3 border-t border-border-soft pt-3">
        <button type="button" onClick={save} disabled={pending} className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
          {pending ? "Saving..." : "Save form"}
        </button>
        {msg && <span className={`text-sm ${msg.ok ? "text-success" : "text-danger"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}
