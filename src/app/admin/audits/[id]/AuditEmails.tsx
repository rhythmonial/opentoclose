"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { emailHtml, emailPlain, fillAuditEmail, type AuditEmailFields } from "@/lib/auditEmails";

export type AuditTemplate = { key: string; label: string; subject: string; body: string; font?: string };
import { EmailDraftLink } from "@/components/EmailDraftLink";
import { logEmailSent, resetEmailDraft, saveEmailDraft } from "./emailActions";

const BTN = "rounded-lg px-4 py-2 text-sm font-semibold";
const INPUT = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent";
const LABEL = "font-caption text-[11px] font-semibold uppercase tracking-wide text-ink-faint";

export type SentEmail = {
  id: string;
  template_key: string;
  subject: string;
  body: string;
  to_email: string | null;
  cc_email: string | null;
  sent_at: string;
};
type Draft = { subject: string; body: string };

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

function Preview({ to, cc, subject, body, font }: { to: string | null; cc: string | null; subject: string; body: string; font?: string }) {
  return (
    <div className="rounded-lg border border-border-soft bg-bg p-4 text-sm text-ink">
      <div className="flex flex-col gap-0.5 border-b border-border-soft pb-3 text-xs text-ink-soft">
        <div>
          <span className="font-semibold text-ink-faint">To: </span>
          {to ?? "—"}
        </div>
        {cc && (
          <div>
            <span className="font-semibold text-ink-faint">Cc: </span>
            {cc}
          </div>
        )}
        <div>
          <span className="font-semibold text-ink-faint">Subject: </span>
          <span className="font-semibold text-ink">{subject}</span>
        </div>
      </div>
      <div className="pt-3" dangerouslySetInnerHTML={{ __html: emailHtml(body, font) }} />
    </div>
  );
}

// The audit page's email section: pick a template and see the email as it
// will go (the merge fields filled in); the pencil edits and saves it. Copy
// puts it on the clipboard (links on their words), and Send opens a new
// email in the default mail app with the to, cc and subject filled in, ready
// for the paste, and adds it to the history underneath.
export function AuditEmails({
  auditId,
  email,
  cc,
  fields,
  drafts,
  history,
  templates,
}: {
  templates: AuditTemplate[];
  auditId: string;
  email: string;
  cc?: string | null;
  fields: AuditEmailFields;
  drafts: Record<string, Draft>;
  history: SentEmail[];
}) {
  const router = useRouter();
  const [key, setKey] = useState("");
  const [local, setLocal] = useState<Record<string, Draft>>(drafts);
  const [editing, setEditing] = useState(false);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const template = templates.find((t) => t.key === key);
  const labelOf = (k: string) => templates.find((t) => t.key === k)?.label ?? k;
  const base: Draft | null = template ? { subject: fillAuditEmail(template.subject, fields), body: fillAuditEmail(template.body, fields) } : null;
  const current = key ? (local[key] ?? base) : null;
  const edited = Boolean(key && local[key]);

  function pick(next: string) {
    setKey(next);
    setEditing(false);
    setCopied(null);
    setError(null);
  }

  function startEdit() {
    if (!current) return;
    setSubject(current.subject);
    setBody(current.body);
    setError(null);
    setEditing(true);
  }

  function save() {
    start(async () => {
      const res = await saveEmailDraft(auditId, key, subject, body);
      if (!res.ok) return void setError(res.error ?? "Couldn't save.");
      setLocal((l) => ({ ...l, [key]: { subject, body } }));
      setEditing(false);
      router.refresh();
    });
  }

  function reset() {
    start(async () => {
      const res = await resetEmailDraft(auditId, key);
      if (!res.ok) return void setError(res.error ?? "Couldn't reset.");
      setLocal((l) => {
        const rest = { ...l };
        delete rest[key];
        return rest;
      });
      setEditing(false);
      router.refresh();
    });
  }

  async function copy() {
    if (!current) return;
    try {
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([emailHtml(current.body, template?.font)], { type: "text/html" }),
            "text/plain": new Blob([emailPlain(current.body)], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(emailPlain(current.body));
      }
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
    window.setTimeout(() => setCopied(null), 2500);
  }

  // Send was clicked: the mail app opens, and it goes in the history.
  function sent() {
    if (!current) return;
    const { subject: s, body: b } = current;
    start(async () => {
      await logEmailSent(auditId, key, s, b, email, cc ?? null);
      setLocal((l) => {
        const rest = { ...l };
        delete rest[key];
        return rest;
      });
      router.refresh();
    });
  }

  return (
    <section
      className="mt-5 flex flex-col gap-4 rounded-xl border border-border bg-surface p-5"
      // Edits here aren't the audit's own fields, so they don't start its autosave.
      onChange={(e) => e.stopPropagation()}
      onInput={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault();
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-sm font-semibold text-ink">Email</h2>
        <select
          value={key}
          onChange={(e) => pick(e.target.value)}
          aria-label="Email template"
          className={`rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent ${key ? "text-ink" : "text-ink-faint"}`}
        >
          <option value="">Choose an email template&hellip;</option>
          {templates.map((t) => (
            <option key={t.key} value={t.key} className="text-ink">
              {t.label}
            </option>
          ))}
        </select>
      </div>

      {current && !editing && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={copy} className={`${BTN} border border-accent bg-surface text-accent`}>
              {copied === "yes" ? "Copied!" : copied === "failed" ? "Couldn't copy" : "Copy"}
            </button>
            <EmailDraftLink to={email} cc={cc} subject={current.subject} onClick={sent} className={`${BTN} bg-accent text-white`}>
              Send
            </EmailDraftLink>
            <button type="button" onClick={startEdit} aria-label="Edit this email" title="Edit this email" className="ml-auto flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-bg hover:text-accent">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </button>
          </div>
          {edited && <p className="-mt-2 text-xs text-ink-faint">Edited and saved. It stays until you send it or reset it.</p>}
          <Preview to={email} cc={cc ?? null} subject={current.subject} body={current.body} font={template?.font} />
        </>
      )}

      {current && editing && (
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className={LABEL}>Subject</span>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} className={INPUT} />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL}>Email</span>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={16} className={`${INPUT} font-mono text-[13px] leading-relaxed`} />
          </label>
          <p className="text-xs text-ink-faint">
            Put words in [brackets] followed by (the link) to link them, and **double stars** around words to bold them.
          </p>
          {error && <p className="text-xs text-danger">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={save} className={`${BTN} bg-accent text-white disabled:opacity-60`}>
              {pending ? "Saving…" : "Save"}
            </button>
            <button type="button" onClick={() => setEditing(false)} className={`${BTN} border border-border text-ink-soft`}>
              Cancel
            </button>
            {edited && (
              <button type="button" disabled={pending} onClick={reset} className={`${BTN} ml-auto text-ink-soft hover:text-danger`}>
                Reset to template
              </button>
            )}
          </div>
        </div>
      )}

      {!current && <p className="text-sm text-ink-faint">Pick a template to see the email as it will go.</p>}

      <details className="rounded-lg border border-border-soft">
        <summary className="cursor-pointer px-4 py-2.5 font-caption text-xs font-bold uppercase tracking-wide text-ink-faint">
          History ({history.length})
        </summary>
        <div className="flex flex-col gap-2 border-t border-border-soft p-3">
          {history.length === 0 && <p className="text-sm text-ink-faint">Nothing sent from here yet.</p>}
          {history.map((h) => (
            <details key={h.id} className="rounded-lg border border-border-soft">
              <summary className="cursor-pointer px-3 py-2 text-sm">
                <span className="font-semibold text-ink">{labelOf(h.template_key)}</span>
                <span className="text-ink-soft"> &middot; {h.subject}</span>
                <span className="block text-xs text-ink-faint">{when(h.sent_at)}</span>
              </summary>
              <div className="p-3 pt-0">
                <Preview to={h.to_email} cc={h.cc_email} subject={h.subject} body={h.body} font={templates.find((t) => t.key === h.template_key)?.font} />
              </div>
            </details>
          ))}
        </div>
      </details>
    </section>
  );
}
