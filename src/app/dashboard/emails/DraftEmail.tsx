"use client";

import { useState } from "react";
import { setUrlParam } from "@/lib/urlState";
import { emailHtml, emailPlain } from "@/lib/auditEmails";
import { UPSELL_BUNDLE, UPSELL_HOURLY_RATE } from "@/lib/audits";

export type DraftTemplate = { id: string; category: string; label: string; subject: string; body: string };
export type DraftClient = {
  id: string;
  name: string;
  people: { id: string; name: string; email: string }[];
  hours_used: string;
  hours_purchased: string;
};

const SELECT = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent";

// Fills {{fields}} we know for the client; the rest show as [field] to fill
// in by hand. {{#block}} markers are dropped and their text kept.
function fill(text: string, values: Record<string, string>) {
  return text
    .replace(/\{\{[#/][a-z_]+\}\}\n?/g, "")
    .replace(/\{\{([a-z_]+)\}\}/g, (_all, k: string) => values[k] || `[${k.replace(/_/g, " ")}]`);
}

// HQ > Emails > Drafting: pick a canned email and a client to see it filled
// in, then Send opens it in your email app. The picks are kept in the address.
export function DraftEmail({
  templates,
  clients,
  initial,
}: {
  templates: DraftTemplate[];
  clients: DraftClient[];
  initial: { template: string; client: string; person: string };
}) {
  const [templateId, setTemplateId] = useState(initial.template);
  const [clientId, setClientId] = useState(initial.client);
  const [personId, setPersonId] = useState(initial.person);
  const [edit, setEdit] = useState<{ subject: string; body: string } | null>(null);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);

  const template = templates.find((t) => t.id === templateId);
  const client = clients.find((c) => c.id === clientId);
  const person = client?.people.find((p) => p.id === personId) ?? client?.people[0];
  const first = person?.name.trim().split(/\s+/)[0] ?? "";
  const values: Record<string, string> = {
    first_name: first,
    greeting: first,
    name: person?.name ?? "",
    email: person?.email ?? "",
    team: client?.name ?? "",
    hours_used: client?.hours_used ?? "",
    hours_purchased: client?.hours_purchased ?? "",
    hourly_rate: String(UPSELL_HOURLY_RATE),
    bundle_price: String(UPSELL_BUNDLE.price),
    bundle_savings: `$${UPSELL_BUNDLE.hours * UPSELL_HOURLY_RATE - UPSELL_BUNDLE.price}`,
  };
  const subject = edit?.subject ?? (template ? fill(template.subject, values) : "");
  const body = edit?.body ?? (template ? fill(template.body, values) : "");
  const mailto = `mailto:${encodeURIComponent(person?.email ?? "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(emailPlain(body))}`;

  const groups = [...new Set(templates.map((t) => t.category))];

  async function copy() {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([emailHtml(body)], { type: "text/html" }),
          "text/plain": new Blob([emailPlain(body)], { type: "text/plain" }),
        }),
      ]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="mt-5 flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <select
          value={templateId}
          aria-label="Canned email"
          onChange={(e) => {
            setTemplateId(e.target.value);
            setEdit(null);
            setEditing(false);
            setUrlParam("template", e.target.value || null);
          }}
          className={SELECT}
        >
          <option value="">Choose a canned email&hellip;</option>
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {templates
                .filter((t) => t.category === g)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        <select
          value={clientId}
          aria-label="Client"
          onChange={(e) => {
            setClientId(e.target.value);
            setPersonId("");
            setEdit(null);
            setEditing(false);
            setUrlParam("client", e.target.value || null);
            setUrlParam("person", null);
          }}
          className={SELECT}
        >
          <option value="">Choose a client&hellip;</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={person?.id ?? ""}
          aria-label="Send to"
          disabled={!client || client.people.length === 0}
          onChange={(e) => {
            setPersonId(e.target.value);
            setEdit(null);
            setEditing(false);
            setUrlParam("person", e.target.value || null);
          }}
          className={`${SELECT} disabled:opacity-50`}
        >
          {!client && <option value="">Send to&hellip;</option>}
          {client && client.people.length === 0 && <option value="">No one on this client yet</option>}
          {client?.people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
              {p.email ? ` (${p.email})` : ""}
            </option>
          ))}
        </select>
      </div>

      {template && (
        <div className="rounded-xl border border-border bg-surface p-4">
          {editing && edit ? (
            <div className="flex flex-col gap-2">
              <input
                value={edit.subject}
                onChange={(e) => setEdit({ ...edit, subject: e.target.value })}
                aria-label="Subject"
                className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink"
              />
              <textarea
                value={edit.body}
                onChange={(e) => setEdit({ ...edit, body: e.target.value })}
                rows={14}
                aria-label="Email"
                className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink"
              />
            </div>
          ) : (
            <div className="text-sm text-ink">
              <div className="flex flex-col gap-0.5 border-b border-border-soft pb-3 text-xs text-ink-soft">
                <div>
                  <span className="font-semibold">To:</span> {person?.email || "\u2014"}
                </div>
                <div>
                  <span className="font-semibold">Subject:</span> <span className="text-ink">{subject}</span>
                </div>
              </div>
              <div className="mt-3" dangerouslySetInnerHTML={{ __html: emailHtml(body) }} />
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
            {edit && (
              <button
                type="button"
                onClick={() => {
                  setEdit(null);
                  setEditing(false);
                }}
                className="text-xs font-semibold text-ink-soft hover:text-danger"
              >
                Undo my edits
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (!edit) setEdit({ subject, body });
                setEditing(!editing);
              }}
              className="text-xs font-semibold text-ink-soft hover:text-ink"
            >
              {editing ? "Preview" : "Edit"}
            </button>
            <button type="button" onClick={copy} className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-ink-soft hover:text-ink">
              {copied ? "Copied" : "Copy with links"}
            </button>
            <a href={mailto} className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white">
              Send
            </a>
          </div>
          <p className="mt-2 text-right text-[11px] text-ink-faint">
            Send opens it in your email app as plain text (links show as their address). For clickable links, copy it and paste into the email instead.
          </p>
        </div>
      )}
    </div>
  );
}
