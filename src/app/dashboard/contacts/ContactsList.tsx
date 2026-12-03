"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Tables } from "@/lib/supabase/types";
import { setUrlParam } from "@/lib/urlState";
import { CONTACT_STAGES, STAGE_STYLE, stageLabel, type ContactStage } from "@/lib/contactStages";
import { deleteContacts, linkContacts, saveContact, setContactsStage, setContactsUnsubscribed, tagContacts } from "./email-actions";
import { connectionsFor, listFrom, type ContactLink } from "@/lib/contactConnections";
import { ImportContacts } from "./ImportContacts";

type Contact = Tables<"email_contacts">;

const INPUT = "rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent";
const PAGE = 300;

export const contactName = (c: Pick<Contact, "first_name" | "last_name">) =>
  [c.first_name, c.last_name].filter(Boolean).join(" ");

// Can be emailed, or why not.
export function contactStatus(c: Contact) {
  if (c.complained_at) return "Marked as spam";
  if (c.bounced_at) return "Bounced";
  if (c.unsubscribed_at) return "Unsubscribed";
  return "Subscribed";
}

const STATUSES = ["Subscribed", "Unsubscribed", "Bounced", "Marked as spam"];

export function ContactsList({
  contacts,
  links,
  initial,
}: {
  contacts: Contact[];
  links: ContactLink[];
  initial: { q: string; tag: string; status: string; stage: string; source: string };
}) {
  const router = useRouter();
  const [q, setQ] = useState(initial.q);
  const [tag, setTag] = useState(initial.tag);
  const [status, setStatus] = useState(initial.status);
  const [stage, setStage] = useState(initial.stage);
  const [source, setSource] = useState(initial.source);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Contact | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [bulkTag, setBulkTag] = useState("");
  const [busy, setBusy] = useState(false);

  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of contacts) for (const t of c.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [contacts]);
  const sources = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of contacts) for (const s of c.sources) counts.set(s, (counts.get(s) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [contacts]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return contacts.filter(
      (c) =>
        (!tag || c.tags.includes(tag)) &&
        (!source || c.sources.includes(source)) &&
        (!status || contactStatus(c) === status) &&
        (!stage || c.stage === stage) &&
        (!needle ||
          [c.email, c.first_name, c.last_name, c.company, c.phone, c.states.join(", "), c.tools.join(", ")].some((v) =>
            v?.toLowerCase().includes(needle),
          )),
    );
  }, [contacts, q, tag, source, status, stage]);

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const c of contacts) {
      out[contactStatus(c)] = (out[contactStatus(c)] ?? 0) + 1;
      out[c.stage] = (out[c.stage] ?? 0) + 1;
    }
    return out;
  }, [contacts]);

  const allShownSelected = filtered.length > 0 && filtered.every((c) => selected.has(c.id));
  const toggle = (id: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function bulk(run: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true);
    const res = await run();
    setBusy(false);
    if (!res.ok) window.alert(res.error ?? "Something went wrong.");
    else router.refresh();
    return res.ok;
  }

  const filter = (key: "q" | "tag" | "status" | "stage" | "source", value: string) => {
    if (key === "q") setQ(value);
    if (key === "tag") setTag(value);
    if (key === "source") setSource(value);
    if (key === "status") setStatus(value);
    if (key === "stage") setStage(value);
    setUrlParam(key, value);
    setShown(PAGE);
  };

  return (
    <div className="mt-6 flex flex-col gap-4">
      {/* By stage (click to filter). */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[{ key: "", plural: "All contacts" }, ...CONTACT_STAGES].map((st) => {
          const n = st.key ? (counts[st.key] ?? 0) : contacts.length;
          const on = stage === st.key;
          return (
            <button
              key={st.key || "all"}
              type="button"
              onClick={() => filter("stage", st.key)}
              className={`rounded-xl border px-4 py-3 text-left ${on ? "border-accent bg-accent-soft/40" : "border-border bg-surface hover:border-accent/50"}`}
            >
              <div className="font-caption text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{st.plural}</div>
              <div className="font-display text-2xl font-bold text-navy">{n.toLocaleString()}</div>
            </button>
          );
        })}
      </div>

      {/* Filters and actions. */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={q}
          onChange={(e) => filter("q", e.target.value)}
          // On a phone, move the search box to the top of the screen so the
          // results show above the keyboard (after it has opened).
          onFocus={(e) => {
            const box = e.currentTarget;
            if (window.matchMedia("(max-width: 767px)").matches) {
              setTimeout(() => box.scrollIntoView({ block: "start", behavior: "smooth" }), 300);
            }
          }}
          placeholder="Search name, email, company, state…"
          className={`${INPUT} min-w-[14rem] flex-1 scroll-mt-2`}
        />
        <select value={tag} onChange={(e) => filter("tag", e.target.value)} className={INPUT}>
          <option value="">All tags</option>
          {tags.map(([t, n]) => (
            <option key={t} value={t}>
              {t} ({n})
            </option>
          ))}
        </select>
        <select value={source} onChange={(e) => filter("source", e.target.value)} className={INPUT}>
          <option value="">All sources</option>
          {sources.map(([s, n]) => (
            <option key={s} value={s}>
              {s} ({n})
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => filter("status", e.target.value)} className={INPUT}>
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s} ({(counts[s] ?? 0).toLocaleString()})
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="rounded-lg border border-accent px-4 py-2 text-sm font-semibold text-accent hover:bg-accent-soft/40"
        >
          Add contact
        </button>
        <button
          type="button"
          onClick={() => setImporting(true)}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white"
        >
          Import
        </button>
      </div>

      {/* With some chosen: tag, unsubscribe or delete them. */}
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-accent/40 bg-accent-soft/30 px-3 py-2 text-sm">
          <span className="font-semibold text-navy">{selected.size} selected</span>
          <input
            value={bulkTag}
            onChange={(e) => setBulkTag(e.target.value)}
            placeholder="Tag"
            list="lead-tags"
            className={`${INPUT} w-40 py-1.5`}
          />
          <datalist id="lead-tags">
            {tags.map(([t]) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <button
            type="button"
            disabled={busy || !bulkTag.trim()}
            onClick={() => bulk(() => tagContacts([...selected], bulkTag, true))}
            className="rounded-lg border border-accent px-3 py-1.5 font-semibold text-accent disabled:opacity-40"
          >
            Add tag
          </button>
          <button
            type="button"
            disabled={busy || !bulkTag.trim()}
            onClick={() => bulk(() => tagContacts([...selected], bulkTag, false))}
            className="rounded-lg border border-border px-3 py-1.5 font-semibold text-ink-soft disabled:opacity-40"
          >
            Remove tag
          </button>
          <span className="mx-1 h-5 w-px bg-border" />
          <select
            value=""
            disabled={busy}
            onChange={(e) => e.target.value && bulk(() => setContactsStage([...selected], e.target.value))}
            className={`${INPUT} py-1.5`}
            aria-label="Set stage"
          >
            <option value="">Set stage…</option>
            {CONTACT_STAGES.map((st) => (
              <option key={st.key} value={st.key}>
                {st.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => bulk(() => setContactsUnsubscribed([...selected], true))}
            className="rounded-lg border border-border px-3 py-1.5 font-semibold text-ink-soft disabled:opacity-40"
          >
            Unsubscribe
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (window.confirm(`Delete ${selected.size} contact${selected.size === 1 ? "" : "s"}? This can't be undone.`)) {
                if (await bulk(() => deleteContacts([...selected]))) setSelected(new Set());
              }
            }}
            className="rounded-lg border border-danger/40 px-3 py-1.5 font-semibold text-danger disabled:opacity-40"
          >
            Delete
          </button>
          <button type="button" onClick={() => setSelected(new Set())} className="ml-auto text-xs text-ink-soft underline">
            Clear selection
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs text-ink-faint">
            <tr>
              <th className="w-10 px-3 py-2">
                <input
                  type="checkbox"
                  aria-label="Select all shown"
                  checked={allShownSelected}
                  onChange={() =>
                    setSelected((s) => {
                      const next = new Set(s);
                      for (const c of filtered) {
                        if (allShownSelected) next.delete(c.id);
                        else next.add(c.id);
                      }
                      return next;
                    })
                  }
                  className="h-4 w-4"
                />
              </th>
              <th className="px-3 py-2 font-semibold">Name</th>
              <th className="px-3 py-2 font-semibold">Stage</th>
              <th className="px-3 py-2 font-semibold">Email</th>
              <th className="px-3 py-2 font-semibold">Company</th>
              <th className="px-3 py-2 font-semibold">Tags</th>
              <th className="px-3 py-2 font-semibold">Source</th>
              <th className="px-3 py-2 font-semibold">Status</th>
              <th className="px-3 py-2 font-semibold">Added</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, shown).map((c) => {
              const st = contactStatus(c);
              return (
                <tr
                  key={c.id}
                  onClick={() => setEditing(c)}
                  className="cursor-pointer border-b border-border-soft last:border-b-0 hover:bg-accent-soft/20"
                >
                  <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${c.email}`}
                      checked={selected.has(c.id)}
                      onChange={() => toggle(c.id)}
                      className="h-4 w-4"
                    />
                  </td>
                  <td className="px-3 py-2 font-medium text-ink">{contactName(c) || <span className="text-ink-faint">—</span>}</td>
                  <td className="px-3 py-2">
                    <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${STAGE_STYLE[c.stage] ?? ""}`}>
                      {stageLabel(c.stage)}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-ink">{c.email}</td>
                  <td className="px-3 py-2 text-ink-soft">{c.company}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {c.tags.map((t) => (
                        <span key={t} className="rounded-full border border-border bg-bg px-2 py-px text-xs text-ink-soft">
                          {t}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-xs text-ink-soft">{c.sources.join(", ")}</td>
                  <td className={`px-3 py-2 text-xs font-semibold ${st === "Subscribed" ? "text-success" : "text-danger"}`}>{st}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-ink-faint">
                    {new Date(c.created_at).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" })}
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-8 text-center text-sm text-ink-faint">
                  {contacts.length === 0 ? "No contacts yet. Import a list or add one." : "No contacts match."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {filtered.length > shown && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE)}
          className="self-center text-sm font-semibold text-accent hover:underline"
        >
          Show more ({(filtered.length - shown).toLocaleString()} more)
        </button>
      )}

      {editing && (
        <LeadEditor
          key={editing === "new" ? "new" : editing.id}
          contact={editing === "new" ? null : editing}
          contacts={contacts}
          links={links}
          onOpen={(c) => setEditing(c)}
          onLinked={() => router.refresh()}
          tagOptions={tags.map(([t]) => t)}
          sourceOptions={sources.map(([s]) => s)}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
      {importing && (
        <ImportContacts
          tagOptions={tags.map(([t]) => t)}
          onClose={() => setImporting(false)}
          onDone={() => router.refresh()}
        />
      )}
    </div>
  );
}

function LeadEditor({
  contact,
  contacts,
  links,
  onOpen,
  onLinked,
  tagOptions,
  sourceOptions,
  onClose,
  onSaved,
}: {
  contact: Contact | null;
  contacts: Contact[];
  links: ContactLink[];
  onOpen: (c: Contact) => void;
  onLinked: () => void;
  tagOptions: string[];
  sourceOptions: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState({
    email: contact?.email ?? "",
    first_name: contact?.first_name ?? "",
    last_name: contact?.last_name ?? "",
    company: contact?.company ?? "",
    phone: contact?.phone ?? "",
    tags: (contact?.tags ?? []).join(", "),
    sources: (contact?.sources ?? []).join(", "),
    states: (contact?.states ?? []).join(", "),
    tools: (contact?.tools ?? []).join(", "),
    notes: contact?.notes ?? "",
    stage: (contact?.stage ?? "subscriber") as ContactStage,
    unsubscribed: Boolean(contact?.unsubscribed_at),
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((o) => ({ ...o, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value }));

  async function save() {
    setBusy(true);
    const res = await saveContact({
      ...f,
      id: contact?.id,
      tags: f.tags.split(","),
      sources: listFrom(f.sources),
      states: listFrom(f.states, 60),
      tools: listFrom(f.tools),
    });
    setBusy(false);
    if (!res.ok) setError(res.error ?? "Couldn't save.");
    else onSaved();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4" onClick={onClose}>
      <div className="mt-10 w-full max-w-lg rounded-xl bg-surface p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-display text-lg font-bold text-navy">{contact ? "Edit contact" : "Add contact"}</h2>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-xs font-semibold text-ink-soft">Email</span>
            <input value={f.email} onChange={set("email")} type="email" className={INPUT} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-ink-soft">First name</span>
            <input value={f.first_name} onChange={set("first_name")} className={INPUT} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-ink-soft">Last name</span>
            <input value={f.last_name} onChange={set("last_name")} className={INPUT} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-ink-soft">Company / team</span>
            <input value={f.company} onChange={set("company")} className={INPUT} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-ink-soft">Phone</span>
            <input value={f.phone} onChange={set("phone")} className={INPUT} />
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-xs font-semibold text-ink-soft">Stage</span>
            <select value={f.stage} onChange={set("stage")} className={INPUT}>
              {CONTACT_STAGES.map((st) => (
                <option key={st.key} value={st.key}>
                  {st.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-xs font-semibold text-ink-soft">Tags (separate with commas)</span>
            <input value={f.tags} onChange={set("tags")} list="lead-editor-tags" className={INPUT} />
            <datalist id="lead-editor-tags">
              {tagOptions.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-xs font-semibold text-ink-soft">Source (where you got them, separate with commas)</span>
            <input value={f.sources} onChange={set("sources")} list="lead-editor-sources" className={INPUT} />
            <datalist id="lead-editor-sources">
              {sourceOptions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-ink-soft">State(s)</span>
            <input value={f.states} onChange={set("states")} className={INPUT} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-ink-soft">Tools used</span>
            <input value={f.tools} onChange={set("tools")} className={INPUT} />
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="text-xs font-semibold text-ink-soft">Notes</span>
            <textarea value={f.notes} onChange={set("notes")} rows={3} className={INPUT} />
          </label>
          <label className="flex items-center gap-2 text-sm text-ink sm:col-span-2">
            <input type="checkbox" checked={f.unsubscribed} onChange={set("unsubscribed")} className="h-4 w-4" />
            Unsubscribed (won&rsquo;t get campaigns)
          </label>
          {contact && (contact.bounced_at || contact.complained_at) && (
            <p className="text-xs text-danger sm:col-span-2">
              {contact.complained_at ? "They marked an email as spam" : "Their email bounced"}, so they won&rsquo;t get campaigns.
            </p>
          )}
          {contact && <Connections contact={contact} contacts={contacts} links={links} onOpen={onOpen} onLinked={onLinked} />}
          {contact && (
            <p className="text-xs text-ink-faint sm:col-span-2">
              Added {contact.source === "site" ? "from the site" : contact.source === "import" ? "by an import" : "by hand"}
            </p>
          )}
        </div>
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
        <div className="mt-5 flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-semibold text-ink-soft">
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={save}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

// The same person under other emails (same name, or linked by hand) and
// their team (same email domain). Click one to open it; link anyone else.
function Connections({
  contact,
  contacts,
  links,
  onOpen,
  onLinked,
}: {
  contact: Contact;
  contacts: Contact[];
  links: ContactLink[];
  onOpen: (c: Contact) => void;
  onLinked: () => void;
}) {
  const { samePerson, sameTeam, linkedIds, domain } = connectionsFor(contact, contacts, links);
  const [adding, setAdding] = useState("");
  const [busy, setBusy] = useState(false);
  const pick = contacts.find((c) => c.email.toLowerCase() === adding.trim().toLowerCase() && c.id !== contact.id);

  async function link(other: string, on: boolean) {
    setBusy(true);
    const res = await linkContacts(contact.id, other, on);
    setBusy(false);
    if (!res.ok) window.alert(res.error ?? "Couldn't save.");
    else {
      setAdding("");
      onLinked();
    }
  }

  const row = (c: Contact, linked: boolean) => (
    <li key={c.id} className="flex items-center gap-2">
      <button type="button" onClick={() => onOpen(c)} className="truncate text-left text-accent hover:underline">
        {contactName(c) || c.email}
        {contactName(c) && <span className="text-ink-faint"> &middot; {c.email}</span>}
      </button>
      {linked && (
        <button type="button" disabled={busy} onClick={() => link(c.id, false)} className="ml-auto shrink-0 text-xs text-ink-faint underline">
          Unlink
        </button>
      )}
    </li>
  );

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-bg px-3 py-2.5 text-sm sm:col-span-2">
      <div>
        <div className="text-xs font-semibold text-ink-soft">Same person, other emails</div>
        {samePerson.length ? (
          <ul className="mt-1 flex flex-col gap-1">{samePerson.map((c) => row(c, linkedIds.has(c.id)))}</ul>
        ) : (
          <p className="mt-1 text-xs text-ink-faint">None found.</p>
        )}
      </div>
      {domain && (
        <div>
          <div className="text-xs font-semibold text-ink-soft">Team (@{domain})</div>
          {sameTeam.length ? (
            <ul className="mt-1 flex flex-col gap-1">{sameTeam.map((c) => row(c, false))}</ul>
          ) : (
            <p className="mt-1 text-xs text-ink-faint">No one else at @{domain}.</p>
          )}
        </div>
      )}
      <div className="flex items-center gap-2">
        <input
          value={adding}
          onChange={(e) => setAdding(e.target.value)}
          list="link-contact-emails"
          placeholder="Link another email…"
          className={`${INPUT} min-w-0 flex-1 py-1.5`}
        />
        <datalist id="link-contact-emails">
          {contacts
            .filter((c) => c.id !== contact.id && !linkedIds.has(c.id))
            .map((c) => (
              <option key={c.id} value={c.email}>
                {contactName(c)}
              </option>
            ))}
        </datalist>
        <button
          type="button"
          disabled={busy || !pick}
          onClick={() => pick && link(pick.id, true)}
          className="shrink-0 rounded-lg border border-accent px-3 py-1.5 text-xs font-semibold text-accent disabled:opacity-40"
        >
          Link
        </button>
      </div>
    </div>
  );
}
