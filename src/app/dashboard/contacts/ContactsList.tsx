"use client";

import { ContactHistoryPanel } from "./ContactHistoryPanel";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Tables } from "@/lib/supabase/types";
import { setUrlParam } from "@/lib/urlState";
import { CONTACT_STAGES, STAGE_STYLE, type ContactStage } from "@/lib/contactStages";
import { connectionsFor, type ContactLink } from "@/lib/contactConnections";
import { ACTIVITY_FILTERS, DELIVERY, DELIVERY_FILTERS, activityOf, deliveryOf, type CampaignInfo, type ContactSend, type Delivery } from "@/lib/contactDelivery";
import {
  addContactEmail,
  createTeammate,
  deleteContacts,
  linkContacts,
  makePrimaryEmail,
  mergeContacts,
  removeContactEmail,
  saveContact,
  setContactsStage,
  setContactsUnsubscribed,
  setContactTags,
  tagContacts,
} from "./email-actions";
import { ImportContacts } from "./ImportContacts";
import { CopyIcon } from "@/components/CopyButton";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";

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

const US_STATES = [
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware",
  "District of Columbia", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas",
  "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi",
  "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New Mexico", "New York",
  "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island",
  "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington",
  "West Virginia", "Wisconsin", "Wyoming",
];

// Counts of each value in a list column, sorted by name.
function counted(contacts: Contact[], pick: (c: Contact) => string[]) {
  const counts = new Map<string, number>();
  for (const c of contacts) for (const v of pick(c)) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

// Contacts as a table: name (stays put when scrolling sideways), company,
// stage and tags, the last two changed right in the table. Click a name to
// open the contact card.
export function ContactsList({
  contacts,
  links,
  campaigns,
  sends,
  initial,
}: {
  contacts: Contact[];
  links: ContactLink[];
  campaigns: CampaignInfo[];
  sends: ContactSend[];
  initial: {
    q: string;
    tag: string;
    status: string;
    stage: string;
    source: string;
    campaign: string;
    delivery: string;
    activity: string;
  };
}) {
  const router = useRouter();
  const [q, setQ] = useState(initial.q);
  const [tag, setTag] = useState(initial.tag);
  const [status, setStatus] = useState(initial.status);
  const [stage, setStage] = useState(initial.stage);
  const [source, setSource] = useState(initial.source);
  const [campaign, setCampaign] = useState(initial.campaign);
  const [delivery, setDelivery] = useState(initial.delivery);
  const [activity, setActivity] = useState(initial.activity);
  // Each contact's sends, latest campaign first; the one shown is the
  // picked campaign's, or their latest.
  const sendsByContact = useMemo(() => {
    const order = new Map(campaigns.map((c, i) => [c.id, i]));
    const map = new Map<string, ContactSend[]>();
    for (const s of sends) {
      if (!s.contact_id || !order.has(s.campaign_id)) continue;
      const list = map.get(s.contact_id) ?? [];
      list.push(s);
      map.set(s.contact_id, list);
    }
    for (const list of map.values()) list.sort((a, b) => (order.get(a.campaign_id) ?? 0) - (order.get(b.campaign_id) ?? 0));
    return map;
  }, [sends, campaigns]);
  const shownSend = (c: Contact) => {
    const list = sendsByContact.get(c.id) ?? [];
    return campaign ? list.find((s) => s.campaign_id === campaign) : list[0];
  };
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Contact | "new" | null>(null);
  const [importing, setImporting] = useState(false);
  const [addMenu, setAddMenu] = useState(false);
  const addRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!addMenu) return;
    const onDown = (e: MouseEvent) => {
      if (!addRef.current?.contains(e.target as Node)) setAddMenu(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setAddMenu(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [addMenu]);
  const [shown, setShown] = useState(PAGE);
  const [bulkTag, setBulkTag] = useState("");
  const [busy, setBusy] = useState(false);
  // Changes made here, shown until the page catches up: table edits, new
  // contacts and connections added or removed on a card.
  const [edits, setEdits] = useState<Record<string, Partial<Pick<Contact, "stage" | "tags">>>>({});
  const [added, setAdded] = useState<Contact[]>([]);
  const [linkChanges, setLinkChanges] = useState<{ link: ContactLink; on: boolean }[]>([]);
  const rows = useMemo(() => {
    const ids = new Set(contacts.map((c) => c.id));
    return [...added.filter((c) => !ids.has(c.id)), ...contacts].map((c) => (edits[c.id] ? { ...c, ...edits[c.id] } : c));
  }, [contacts, added, edits]);
  const allLinks = useMemo(() => {
    const map = new Map(links.map((l) => [`${l.a}|${l.b}`, l]));
    for (const { link, on } of linkChanges) {
      if (on) map.set(`${link.a}|${link.b}`, link);
      else map.delete(`${link.a}|${link.b}`);
    }
    return [...map.values()];
  }, [links, linkChanges]);

  // The Contact column's width, dragged on its header's edge (kept in this
  // browser).
  const [nameWidth, setNameWidth] = useState(220);
  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem("contacts.nameWidth"));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this browser
      if (saved >= 120 && saved <= 480) setNameWidth(saved);
    } catch {}
  }, []);
  const drag = useRef<{ x: number; w: number } | null>(null);
  function startResize(e: React.PointerEvent) {
    e.preventDefault();
    drag.current = { x: e.clientX, w: nameWidth };
    const move = (ev: PointerEvent) => {
      if (!drag.current) return;
      setNameWidth(Math.min(480, Math.max(120, drag.current.w + ev.clientX - drag.current.x)));
    };
    const up = (ev: PointerEvent) => {
      const w = drag.current ? Math.min(480, Math.max(120, drag.current.w + ev.clientX - drag.current.x)) : nameWidth;
      drag.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      try {
        window.localStorage.setItem("contacts.nameWidth", String(w));
      } catch {}
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  const tags = useMemo(() => counted(rows, (c) => c.tags), [rows]);
  const sources = useMemo(() => counted(rows, (c) => c.sources), [rows]);
  const imports = useMemo(() => counted(rows, (c) => c.imports), [rows]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(
      (c) =>
        (!tag || c.tags.includes(tag)) &&
        (!source || c.sources.includes(source) || c.imports.includes(source)) &&
        (!status || contactStatus(c) === status) &&
        (!stage || c.stage === stage) &&
        (!campaign || (sendsByContact.get(c.id) ?? []).some((s) => s.campaign_id === campaign)) &&
        (!delivery || deliveryOf(c, shownSend(c)) === delivery) &&
        (!activity || activityOf(shownSend(c)) === activity) &&
        (!needle ||
          [c.email, ...c.emails, c.first_name, c.last_name, contactName(c), c.company, c.phone, ...c.tags, c.states.join(", "), c.tools.join(", ")].some((v) =>
            v?.toLowerCase().includes(needle),
          )),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q, tag, source, status, stage, campaign, delivery, activity, sendsByContact]);
  // Always A to Z by name (the email when there's no name).
  const sorted = useMemo(
    () => [...filtered].sort((a, b) => (contactName(a) || a.email).localeCompare(contactName(b) || b.email, "en", { sensitivity: "base" })),
    [filtered],
  );

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const c of rows) {
      out[contactStatus(c)] = (out[contactStatus(c)] ?? 0) + 1;
      out[c.stage] = (out[c.stage] ?? 0) + 1;
    }
    return out;
  }, [rows]);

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

  // A stage or tags changed in the table: shown at once, then saved.
  async function edit(c: Contact, change: Partial<Pick<Contact, "stage" | "tags">>) {
    setEdits((e) => ({ ...e, [c.id]: { ...e[c.id], ...change } }));
    const res = change.stage ? await setContactsStage([c.id], change.stage) : await setContactTags(c.id, change.tags ?? []);
    if (!res.ok) {
      window.alert(res.error ?? "Couldn't save.");
      setEdits((e) => {
        const next = { ...e };
        delete next[c.id];
        return next;
      });
    } else router.refresh();
  }

  const filter = (key: "q" | "tag" | "status" | "stage" | "source" | "campaign" | "delivery" | "activity", value: string) => {
    if (key === "campaign") setCampaign(value);
    if (key === "delivery") setDelivery(value);
    if (key === "activity") setActivity(value);
    if (key === "q") setQ(value);
    if (key === "tag") setTag(value);
    if (key === "source") setSource(value);
    if (key === "status") setStatus(value);
    if (key === "stage") setStage(value);
    setUrlParam(key, value);
    setShown(PAGE);
  };

  return (
    <div className="mt-4 flex flex-col gap-4">
      {/* The title line, with + to add a contact or import a list. */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">Everyone on your list: subscribers, leads, clients and past clients.</p>
        <div className="relative shrink-0" ref={addRef}>
          <button
            type="button"
            aria-label="Add a contact or import a list"
            aria-haspopup="menu"
            aria-expanded={addMenu}
            title="Add contact or import"
            onClick={() => setAddMenu((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-xl font-semibold leading-none text-white"
          >
            +
          </button>
          {addMenu && (
            <div
              role="menu"
              className="absolute right-0 top-full z-30 mt-2 min-w-[160px] overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-lg"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAddMenu(false);
                  setEditing("new");
                }}
                className="block w-full px-3.5 py-2 text-left text-sm font-medium text-ink hover:bg-bg"
              >
                Add contact
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setAddMenu(false);
                  setImporting(true);
                }}
                className="block w-full px-3.5 py-2 text-left text-sm font-medium text-ink hover:bg-bg"
              >
                Import
              </button>
            </div>
          )}
        </div>
      </div>

      {/* By stage (click to filter). */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
        {[{ key: "", plural: "All contacts" }, ...CONTACT_STAGES].map((st) => {
          const n = st.key ? (counts[st.key] ?? 0) : rows.length;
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
        <div className="relative min-w-[14rem] flex-1">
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
          placeholder="Search name, email, company, tag, state…"
          className={`${INPUT} w-full scroll-mt-2 pr-9`}
        />
        {q && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => filter("q", "")}
            className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-lg leading-none text-ink-faint hover:text-ink"
          >
            &times;
          </button>
        )}
        </div>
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
          {imports.length > 0 && (
            <optgroup label="Imports">
              {imports.map(([s, n]) => (
                <option key={`import:${s}`} value={s}>
                  {s} ({n})
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <select value={status} onChange={(e) => filter("status", e.target.value)} className={INPUT}>
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s} ({(counts[s] ?? 0).toLocaleString()})
            </option>
          ))}
        </select>
        {campaigns.length > 0 && (
          <>
            <select value={campaign} onChange={(e) => filter("campaign", e.target.value)} className={INPUT} aria-label="Campaign">
              <option value="">Latest campaign</option>
              {campaigns.map((cp) => (
                <option key={cp.id} value={cp.id}>
                  {cp.name}
                </option>
              ))}
            </select>
            <select value={delivery} onChange={(e) => filter("delivery", e.target.value)} className={INPUT} aria-label="Delivery">
              <option value="">Any delivery</option>
              {DELIVERY_FILTERS.map((x) => (
                <option key={x} value={x}>
                  {DELIVERY[x].label}
                </option>
              ))}
            </select>
            <select value={activity} onChange={(e) => filter("activity", e.target.value)} className={INPUT} aria-label="Activity">
              <option value="">Any activity</option>
              {ACTIVITY_FILTERS.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.label}
                </option>
              ))}
            </select>
          </>
        )}
      </div>

      {/* With some chosen: tag, set a stage, unsubscribe or delete them. */}
      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-accent/40 bg-accent-soft/30 px-3 py-2 text-sm">
          <span className="font-semibold text-navy">{selected.size} selected</span>
          <input value={bulkTag} onChange={(e) => setBulkTag(e.target.value)} placeholder="Tag" list="contact-tags" className={`${INPUT} w-40 py-1.5`} />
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
      <datalist id="contact-tags">
        {tags.map(([t]) => (
          <option key={t} value={t} />
        ))}
      </datalist>

      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full min-w-[42rem] border-separate border-spacing-0 text-left text-sm">
          <thead className="text-xs text-ink-faint">
            <tr>
              <th
                style={{ width: nameWidth, minWidth: nameWidth, maxWidth: nameWidth }}
                className="sticky left-0 z-10 border-b border-r border-border bg-surface px-3 py-2 font-semibold"
              >
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Drag to change the Contact column's width"
                  onPointerDown={startResize}
                  className="absolute inset-y-0 -right-1.5 z-20 w-3 cursor-col-resize touch-none hover:bg-accent/20"
                />
                <label className="flex items-center gap-3">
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
                  Contact
                </label>
              </th>
              <th className="border-b border-border px-3 py-2 font-semibold">Stage</th>
              <th className="border-b border-border px-3 py-2 font-semibold">Tags</th>
              <th className="border-b border-border px-3 py-2 text-center font-semibold">Delivery</th>
              <th className="border-b border-border px-3 py-2 text-center font-semibold">Activity</th>
            </tr>
          </thead>
          <tbody>
            {sorted.slice(0, shown).map((c) => (
              <tr key={c.id} className="group">
                <td
                  style={{ width: nameWidth, minWidth: nameWidth, maxWidth: nameWidth }}
                  className="sticky left-0 z-10 border-b border-r border-border-soft bg-surface px-3 py-2 group-hover:bg-bg"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      aria-label={`Select ${c.email}`}
                      checked={selected.has(c.id)}
                      onChange={() => toggle(c.id)}
                      className="h-4 w-4 shrink-0"
                    />
                    <button
                      type="button"
                      onClick={() => setEditing(c)}
                      className="min-w-0 truncate text-left font-medium text-ink hover:text-accent"
                    >
                      {contactName(c) || <span className="text-ink-faint">{c.email}</span>}
                    </button>
                  </div>
                </td>
                <td className="border-b border-border-soft px-3 py-2 group-hover:bg-bg">
                  <select
                    value={c.stage}
                    onChange={(e) => edit(c, { stage: e.target.value as ContactStage })}
                    aria-label={`Stage for ${contactName(c) || c.email}`}
                    className={`cursor-pointer rounded-full border px-2 py-0.5 text-xs font-semibold outline-none ${STAGE_STYLE[c.stage] ?? ""}`}
                  >
                    {CONTACT_STAGES.map((st) => (
                      <option key={st.key} value={st.key}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="border-b border-border-soft px-3 py-2 group-hover:bg-bg">
                  <TagEditor compact tags={c.tags} options={tags.map(([t]) => t)} onChange={(next) => edit(c, { tags: next })} />
                </td>
                <td className="border-b border-border-soft px-3 py-2 text-center group-hover:bg-bg">
                  <DeliveryIcon delivery={deliveryOf(c, shownSend(c))} />
                </td>
                <td className="whitespace-nowrap border-b border-border-soft px-3 py-2 text-center text-xs text-ink-soft group-hover:bg-bg">
                  {(() => {
                    const s = shownSend(c);
                    return s && deliveryOf(c, s) !== "none" ? `${s.open_count} | ${s.click_count}` : "";
                  })()}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-sm text-ink-faint">
                  {rows.length === 0 ? "No contacts yet. Import a list or add one." : "No contacts match."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {filtered.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + PAGE)} className="self-center text-sm font-semibold text-accent hover:underline">
          Show more ({(filtered.length - shown).toLocaleString()} more)
        </button>
      )}

      {editing && (
        <ContactCard
          key={editing === "new" ? "new" : `${editing.id}:${editing.updated_at}`}
          contact={editing === "new" ? null : editing}
          contacts={rows}
          links={allLinks}
          onOpen={(c) => setEditing(c)}
          onChanged={() => router.refresh()}
          onLink={(link, on) => setLinkChanges((l) => [...l, { link, on }])}
          onCreated={(c) => setAdded((a) => [c, ...a])}
          sends={editing === "new" ? [] : (sendsByContact.get(editing.id) ?? [])}
          campaigns={campaigns}
          onReplace={(c) => {
            setAdded((a) => [c, ...a.filter((x) => x.id !== c.id)]);
            setEditing(c);
            router.refresh();
          }}
          tagOptions={tags.map(([t]) => t)}
          sourceOptions={sources.map(([s]) => s)}
          stateOptions={[...US_STATES, ...counted(rows, (c) => c.states).map(([v]) => v).filter((v) => !US_STATES.includes(v))]}
          toolOptions={counted(rows, (c) => c.tools).map(([v]) => v)}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
      {importing && (
        <ImportContacts tagOptions={imports.map(([t]) => t)} onClose={() => setImporting(false)} onDone={() => router.refresh()} />
      )}
    </div>
  );
}

// How tags are written ("Live Event" -> live-event), as they're saved.
const tagSlug = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9 _-]+/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 40);

// Chips with an x to remove, and a picker to add: type to search the tags
// in use, click one, or click the check (or press Enter) to add what's typed
// as a new tag.
function TagEditor({
  tags,
  options,
  onChange,
  compact = false,
  plain = false,
  noun = "tag",
}: {
  tags: string[];
  options: string[];
  onChange: (tags: string[]) => void;
  compact?: boolean;
  // Keep what's typed as is (states, tools) instead of writing it as a tag.
  plain?: boolean;
  noun?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const format = (v: string) => (plain ? v.trim().replace(/\s+/g, " ").slice(0, 60) : tagSlug(v));
  const typed = format(q);
  const needle = q.trim().toLowerCase();
  const has = (list: string[], v: string) => list.some((x) => x.toLowerCase() === v.toLowerCase());
  const matches = options
    .filter((t) => !has(tags, t) && (!needle || t.toLowerCase().includes(needle) || t.includes(typed)))
    .slice(0, plain ? 60 : 8);
  const add = (t: string) => {
    // An existing option keeps its spelling ("texas" -> "Texas").
    const value = options.find((o) => o.toLowerCase() === format(t).toLowerCase()) ?? format(t);
    if (value && !has(tags, value)) onChange([...tags, value]);
    setQ("");
    if (compact) setOpen(false);
  };
  const close = () => {
    setQ("");
    setOpen(false);
  };
  const chip = compact ? "py-px text-xs" : "py-0.5 text-sm";

  return (
    <div className="flex flex-wrap items-center gap-1">
      {tags.map((t) => (
        <span key={t} className={`inline-flex items-center gap-1 rounded-full border border-border bg-bg pl-2 pr-1 text-ink-soft ${chip}`}>
          {t}
          <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(tags.filter((x) => x !== t))} className="text-ink-faint hover:text-danger">
            &times;
          </button>
        </span>
      ))}
      {!open ? (
        <button
          type="button"
          aria-label="Add a tag"
          onClick={() => setOpen(true)}
          className={`rounded-full border border-dashed border-border text-ink-faint hover:border-accent hover:text-accent ${
            compact ? "px-2 py-px text-xs" : "px-2.5 py-0.5 text-sm"
          }`}
        >
          {compact ? "+" : `+ Add ${noun}`}
        </button>
      ) : (
        <div
          className={`relative ${compact ? "" : "w-full"}`}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) close();
          }}
        >
          <div className="flex items-center gap-1">
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (typed) add(q);
                  else if (matches[0]) add(matches[0]);
                }
                if (e.key === "Escape") close();
              }}
              placeholder={compact ? `Search or add a ${noun}` : `Search ${noun}s or type a new one`}
              aria-label={`Search or add a ${noun}`}
              className={
                compact
                  ? "w-36 rounded-full border border-accent bg-bg px-2 py-px text-xs text-ink outline-none"
                  : `${INPUT} min-w-0 flex-1 py-1.5`
              }
            />
            <button
              type="button"
              disabled={!typed}
              onClick={() => add(q)}
              title={typed ? `Add "${typed}"` : "Type a tag to add"}
              aria-label={typed ? `Add ${typed}` : "Add tag"}
              className={`flex shrink-0 items-center justify-center rounded-full bg-accent text-white disabled:opacity-30 ${compact ? "h-5 w-5" : "h-8 w-8"}`}
            >
              <svg viewBox="0 0 24 24" aria-hidden className={compact ? "h-3 w-3" : "h-4 w-4"} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12l5 5L20 7" />
              </svg>
            </button>
          </div>
          {/* In the table the list sits in the row (a pop-up would be cut off
              by the table's scrolling); on the card it drops down. */}
          {matches.length > 0 && compact && (
            <div className="mt-1 flex max-w-[16rem] flex-wrap gap-1">
              {matches.map((t) => (
                <button
                  key={t}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => add(t)}
                  className="rounded-full border border-dashed border-accent/50 px-2 py-px text-xs text-accent hover:bg-accent-soft/40"
                >
                  + {t}
                </button>
              ))}
            </div>
          )}
          {matches.length > 0 && !compact && (
            <ul className="absolute left-0 top-full z-30 mt-1 max-h-56 min-w-[10rem] overflow-y-auto rounded-lg border border-border bg-surface py-1 shadow-lg">
              {matches.map((t) => (
                <li key={t}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => add(t)}
                    className="w-full px-3 py-1 text-left text-xs text-ink hover:bg-accent-soft/40"
                  >
                    {t}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

const shortDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" }) : "";

// Delivery of a campaign: red x (unsubscribed), yellow warning (bounced),
// green check (opened), empty box (not opened), nothing (not sent).
function DeliveryIcon({ delivery }: { delivery: Delivery }) {
  if (delivery === "none") return null;
  const title = DELIVERY[delivery].label;
  const box = "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded";
  if (delivery === "unsubscribed")
    return (
      <span title={title} aria-label={title} className={`${box} bg-danger text-white`}>
        <svg viewBox="0 0 24 24" aria-hidden className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </span>
    );
  if (delivery === "bounced")
    return (
      <span title={title} aria-label={title} className={`${box} text-gold`}>
        <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5" fill="currentColor">
          <path d="M12 2 1 21h22L12 2zm0 6 .01 0L13 15h-2l1-7zm0 9.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5z" />
        </svg>
      </span>
    );
  if (delivery === "opened")
    return (
      <span title={title} aria-label={title} className={`${box} bg-success text-white`}>
        <svg viewBox="0 0 24 24" aria-hidden className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12l5 5L20 7" />
        </svg>
      </span>
    );
  return <span title={title} aria-label={title} className={`${box} border-2 border-ink-faint/60`} />;
}

// Paper-plane icon for the email's subscribed / unsubscribed button.
function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4 20-7z" />
    </svg>
  );
}

// The contact card: company, name, email (with its subscribed button),
// phone, states, tools, stage, tags, notes, connections, sources and when
// they were added.
function ContactCard({
  contact,
  contacts,
  links,
  onOpen,
  onChanged,
  onLink,
  onCreated,
  onReplace,
  sends,
  campaigns,
  tagOptions,
  sourceOptions,
  stateOptions,
  toolOptions,
  onClose,
  onSaved,
}: {
  contact: Contact | null;
  contacts: Contact[];
  links: ContactLink[];
  onOpen: (c: Contact) => void;
  onChanged: () => void;
  onLink: (link: ContactLink, on: boolean) => void;
  onCreated: (c: Contact) => void;
  onReplace: (c: Contact) => void;
  sends: ContactSend[];
  campaigns: CampaignInfo[];
  tagOptions: string[];
  sourceOptions: string[];
  stateOptions: string[];
  toolOptions: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [f, setF] = useState({
    email: contact?.email ?? "",
    first_name: contact?.first_name ?? "",
    last_name: contact?.last_name ?? "",
    company: contact?.company ?? "",
    phone: contact?.phone ?? "",
    stage: (contact?.stage ?? "subscriber") as ContactStage,
    notes: contact?.notes ?? "",
  });
  const [tags, setTags] = useState<string[]>(contact?.tags ?? []);
  const [states, setStates] = useState<string[]>(contact?.states ?? []);
  const [tools, setTools] = useState<string[]>(contact?.tools ?? []);
  const [sources, setSources] = useState<string[]>(contact?.sources ?? []);
  const [newSource, setNewSource] = useState("");
  const [unsubscribed, setUnsubscribed] = useState(Boolean(contact?.unsubscribed_at));
  const [showConnections, setShowConnections] = useState(false);
  const [showCampaigns, setShowCampaigns] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((o) => ({ ...o, [k]: e.target.value }));
  const blocked = Boolean(contact?.bounced_at || contact?.complained_at);
  const connections = contact ? connectionsFor(contact, contacts, links) : null;
  const connectionCount = connections ? connections.samePerson.length + connections.sameTeam.length : 0;
  // Extra emails (the primary is f.email); changes save right away.
  const [emails, setEmails] = useState<string[]>(contact?.emails ?? []);
  const [newEmail, setNewEmail] = useState("");
  const [emailOwner, setEmailOwner] = useState<{ id: string; name: string } | null>(null);

  async function addEmail() {
    if (!contact) return;
    setEmailOwner(null);
    const res = await addContactEmail(contact.id, newEmail);
    if (res.owner) setEmailOwner(res.owner);
    else if (!res.ok) window.alert(res.error ?? "Couldn't add it.");
    else {
      setEmails(res.emails ?? emails);
      setNewEmail("");
      onChanged();
    }
  }
  async function removeEmail(email: string) {
    if (!contact) return;
    const res = await removeContactEmail(contact.id, email);
    if (!res.ok) window.alert(res.error ?? "Couldn't remove it.");
    else {
      setEmails(res.emails ?? emails);
      onChanged();
    }
  }
  async function makePrimary(email: string) {
    if (!contact) return;
    const res = await makePrimaryEmail(contact.id, email);
    if (!res.ok) window.alert(res.error ?? "Couldn't change it.");
    else {
      setF((o) => ({ ...o, email: res.email ?? email }));
      setEmails(res.emails ?? emails);
      onChanged();
    }
  }
  // Saves this card first, then brings the other contact in.
  async function mergeIn(otherId: string, otherName: string) {
    if (!contact) return;
    if (!window.confirm(`Merge ${otherName} into this contact? Their emails, tags, sources, states, tools and notes come here, and their separate contact is removed.`)) return;
    setBusy(true);
    const saved = await saveContact({ ...f, id: contact.id, tags, sources, states, tools, unsubscribed });
    const res = saved.ok ? await mergeContacts(contact.id, otherId) : saved;
    setBusy(false);
    if (!res.ok) setError(res.error ?? "Couldn't merge.");
    else if ("contact" in res && res.contact) onReplace(res.contact);
  }

  // Subscribed (green) / unsubscribed (red): saved right away for a contact
  // that exists.
  async function toggleSubscribed() {
    const next = !unsubscribed;
    setUnsubscribed(next);
    if (!contact) return;
    const res = await setContactsUnsubscribed([contact.id], next);
    if (!res.ok) {
      setUnsubscribed(!next);
      window.alert(res.error ?? "Couldn't save.");
    } else onChanged();
  }

  function addSource() {
    const s = newSource.trim().replace(/\s+/g, " ");
    if (s && !sources.includes(s)) setSources([...sources, s]);
    setNewSource("");
  }

  async function save() {
    setBusy(true);
    const res = await saveContact({
      ...f,
      id: contact?.id,
      tags,
      sources,
      states,
      tools,
      unsubscribed,
    });
    setBusy(false);
    if (!res.ok) setError(res.error ?? "Couldn't save.");
    else onSaved();
  }

  const pressedOutside = useRef(false);
  const label = "text-xs font-semibold text-ink-soft";
  const heading = "rounded-lg border border-transparent bg-transparent px-1 py-0.5 outline-none hover:border-border focus:border-accent";
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4"
      onMouseDown={(e) => {
        pressedOutside.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (pressedOutside.current && e.target === e.currentTarget) onClose();
        pressedOutside.current = false;
      }}
    >
      <div className="mt-10 w-full max-w-lg rounded-xl bg-surface p-5 shadow-xl">
        <div className="flex flex-col gap-3">
          <input
            value={f.company}
            onChange={set("company")}
            placeholder="Company name"
            aria-label="Company name"
            className={`${heading} w-full font-caption text-xs font-semibold uppercase tracking-wide text-ink-faint`}
          />
          <div className="flex gap-2">
            <input
              value={f.first_name}
              onChange={set("first_name")}
              placeholder="First name"
              aria-label="First name"
              className={`${heading} min-w-0 flex-1 font-display text-xl font-bold text-navy`}
            />
            <input
              value={f.last_name}
              onChange={set("last_name")}
              placeholder="Last name"
              aria-label="Last name"
              className={`${heading} min-w-0 flex-1 font-display text-xl font-bold text-navy`}
            />
          </div>

          <div className="flex items-center gap-2">
            <CopyIcon text={f.email.trim()} />
            {contact && emails.length > 0 && (
              <span title="Primary email (campaigns go here)" className="shrink-0 text-gold">
                <Star filled />
              </span>
            )}
            <input value={f.email} onChange={set("email")} type="email" placeholder="Email" aria-label="Primary email" className={`${INPUT} min-w-0 flex-1`} />
            <button
              type="button"
              onClick={toggleSubscribed}
              disabled={blocked}
              title={blocked ? "Can't get campaigns" : unsubscribed ? "Unsubscribed (click to subscribe)" : "Subscribed (click to unsubscribe)"}
              aria-label={unsubscribed ? "Unsubscribed. Click to subscribe." : "Subscribed. Click to unsubscribe."}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white disabled:opacity-60 ${
                unsubscribed || blocked ? "bg-danger" : "bg-success"
              }`}
            >
              <SendIcon />
            </button>
          </div>
          {contact && (
            <div className="-mt-1 flex flex-col gap-1.5">
              {emails.map((e) => (
                <div key={e} className="flex items-center gap-2 text-sm">
                  <CopyIcon text={e} />
                  <button
                    type="button"
                    onClick={() => makePrimary(e)}
                    title="Make this the primary email (campaigns go here)"
                    aria-label={`Make ${e} the primary email`}
                    className="shrink-0 text-ink-faint hover:text-gold"
                  >
                    <Star filled={false} />
                  </button>
                  <span className="min-w-0 flex-1 truncate text-ink-soft">{e}</span>
                  <button type="button" onClick={() => removeEmail(e)} aria-label={`Remove ${e}`} className="shrink-0 px-1 text-ink-faint hover:text-danger">
                    &times;
                  </button>
                </div>
              ))}
              <div className="flex items-center gap-2">
                <input
                  value={newEmail}
                  onChange={(e) => {
                    setNewEmail(e.target.value);
                    setEmailOwner(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (newEmail.trim()) void addEmail();
                    }
                  }}
                  type="email"
                  placeholder="Add another email"
                  className={`${INPUT} min-w-0 flex-1 py-1.5`}
                />
                <button
                  type="button"
                  disabled={!newEmail.trim()}
                  onClick={addEmail}
                  className="shrink-0 rounded-lg border border-accent px-3 py-1.5 text-xs font-semibold text-accent disabled:opacity-40"
                >
                  Add
                </button>
              </div>
              {emailOwner && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-gold/40 bg-gold/10 px-3 py-2 text-xs text-ink">
                  <span>That email belongs to {emailOwner.name}.</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => mergeIn(emailOwner.id, emailOwner.name)}
                    className="rounded-lg border border-accent bg-surface px-2 py-0.5 font-semibold text-accent"
                  >
                    Merge them into this contact
                  </button>
                </div>
              )}
            </div>
          )}
          {blocked && (
            <p className="-mt-1 text-xs text-danger">
              {contact?.complained_at ? "They marked an email as spam" : "Their email bounced"}, so they won&rsquo;t get campaigns.
            </p>
          )}

          <label className="flex flex-col gap-1">
            <span className={label}>Phone</span>
            <input value={f.phone} onChange={set("phone")} className={INPUT} />
          </label>
          <div className="flex flex-col gap-1">
            <span className={label}>States</span>
            <TagEditor plain noun="state" tags={states} options={stateOptions} onChange={setStates} />
          </div>
          <div className="flex flex-col gap-1">
            <span className={label}>Tools</span>
            <TagEditor plain noun="tool" tags={tools} options={toolOptions} onChange={setTools} />
          </div>
          <div className="flex flex-col gap-1">
            <span className={label}>Tags</span>
            <TagEditor tags={tags} options={tagOptions} onChange={setTags} />
          </div>
          <label className="flex flex-col gap-1">
            <span className={label}>Stage</span>
            <select value={f.stage} onChange={set("stage")} className={INPUT}>
              {CONTACT_STAGES.map((st) => (
                <option key={st.key} value={st.key}>
                  {st.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className={label}>Notes</span>
            <textarea value={f.notes} onChange={set("notes")} rows={3} className={INPUT} />
          </label>

          {contact && connections && (
            <div className="rounded-lg border border-border bg-bg">
              <button
                type="button"
                onClick={() => setShowConnections((v) => !v)}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-ink-soft"
                aria-expanded={showConnections}
              >
                <span>
                  Connections <span className="ml-1 rounded-full bg-surface px-1.5 py-px text-ink-faint">{connectionCount}</span>
                </span>
                <span aria-hidden>{showConnections ? "▴" : "▾"}</span>
              </button>
              {showConnections && (
                <Connections
                  contact={contact}
                  contacts={contacts}
                  links={links}
                  onOpen={onOpen}
                  onLink={onLink}
                  onCreated={onCreated}
                  onMerge={(c) => mergeIn(c.id, contactName(c) || c.email)}
                />
              )}
            </div>
          )}

          {contact && (
            <div className="rounded-lg border border-border bg-bg">
              <button
                type="button"
                onClick={() => setShowCampaigns((v) => !v)}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-ink-soft"
                aria-expanded={showCampaigns}
              >
                <span>
                  Campaign details <span className="ml-1 rounded-full bg-surface px-1.5 py-px text-ink-faint">{sends.length}</span>
                </span>
                <span aria-hidden>{showCampaigns ? "\u25B4" : "\u25BE"}</span>
              </button>
              {showCampaigns && (
                <div className="border-t border-border px-3 py-2.5">
                  {sends.length === 0 ? (
                    <p className="text-xs text-ink-faint">No campaigns sent to them yet.</p>
                  ) : (
                    <ul className="flex flex-col gap-2.5">
                      {sends.map((s) => {
                        const cp = campaigns.find((x) => x.id === s.campaign_id);
                        const dlv = deliveryOf(contact, s);
                        return (
                          <li key={s.campaign_id} className="flex flex-col gap-0.5 text-sm">
                            <div className="flex items-center gap-2">
                              <DeliveryIcon delivery={dlv} />
                              <span className="min-w-0 truncate font-semibold text-ink">{cp?.name ?? "Campaign"}</span>
                              <span className="ml-auto shrink-0 text-xs text-ink-faint">{shortDate(s.sent_at ?? cp?.started_at ?? null)}</span>
                            </div>
                            <div className="pl-6 text-xs text-ink-soft">
                              {DELIVERY[dlv].label} &middot; {s.open_count} open{s.open_count === 1 ? "" : "s"} &middot; {s.click_count} click
                              {s.click_count === 1 ? "" : "s"}
                              {s.opened_at && <> &middot; first opened {shortDate(s.opened_at)}</>}
                              {s.clicked_at && <> &middot; first clicked {shortDate(s.clicked_at)}</>}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {!blocked && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border pt-2.5 text-xs">
                      <span className={unsubscribed ? "font-semibold text-danger" : "text-ink-soft"}>
                        {unsubscribed ? "Unsubscribed from all campaigns" : "Gets campaigns"}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (unsubscribed || window.confirm("Unsubscribe them from all campaigns?")) void toggleSubscribed();
                        }}
                        className={`rounded-md border px-2.5 py-1 font-semibold ${
                          unsubscribed
                            ? "border-border bg-surface text-accent hover:border-accent"
                            : "border-danger/40 bg-surface text-danger hover:bg-danger hover:text-white"
                        }`}
                      >
                        {unsubscribed ? "Resubscribe" : "Unsubscribe from all"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {contact && <ContactHistoryPanel key={contact.id} contactId={contact.id} />}

          <div className="flex flex-col gap-1">
            <span className={label}>Source</span>
            <div className="flex flex-wrap items-center gap-1">
              {sources.map((s) => (
                <span key={s} className="inline-flex items-center gap-1 rounded-full border border-border bg-bg py-px pl-2 pr-1 text-xs text-ink-soft">
                  {s}
                  <button type="button" aria-label={`Remove ${s}`} onClick={() => setSources(sources.filter((x) => x !== s))} className="text-ink-faint hover:text-danger">
                    &times;
                  </button>
                </span>
              ))}
            </div>
            <div className="mt-1 flex items-center gap-2">
              <input
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSource();
                  }
                }}
                list="card-sources"
                placeholder="Add a source (pick one or type a new one)"
                className={`${INPUT} min-w-0 flex-1 py-1.5`}
              />
              <datalist id="card-sources">
                {sourceOptions
                  .filter((s) => !sources.includes(s))
                  .map((s) => (
                    <option key={s} value={s} />
                  ))}
              </datalist>
              <button
                type="button"
                disabled={!newSource.trim()}
                onClick={addSource}
                className="shrink-0 rounded-lg border border-accent px-3 py-1.5 text-xs font-semibold text-accent disabled:opacity-40"
              >
                Add
              </button>
            </div>
          </div>

          {contact && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-faint">
              <span>
                Added on{" "}
                {new Date(contact.created_at).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric" })}
              </span>
              {(contact?.imports ?? []).map((s) => (
                <span
                  key={`import:${s}`}
                  title="Imported (can't be changed)"
                  className="inline-flex items-center gap-1 rounded-full border border-border-soft bg-surface px-2 py-px text-xs text-ink-faint"
                >
                  <span aria-hidden>&#128274;</span> Import: {s}
                </span>
              ))}
            </div>
          )}
        </div>
        {error && <p className="mt-3 text-sm text-danger">{error}</p>}
        <div className="mt-5 flex items-center gap-2">
          {contact && (
            // Trash, then "Delete?" to confirm.
            <form
              action={async () => {
                const res = await deleteContacts([contact.id]);
                if (!res.ok) setError(res.error ?? "Couldn't delete.");
                else onSaved();
              }}
            >
              <ConfirmDeleteButton title="Delete this contact" size="lg" />
            </form>
          )}
          <button type="button" onClick={onClose} className="ml-auto rounded-lg px-4 py-2 text-sm font-semibold text-ink-soft">
            Cancel
          </button>
          <button type="button" disabled={busy} onClick={save} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? "Saving…" : contact ? "Save" : "Add contact"}
          </button>
        </div>
      </div>
    </div>
  );
}

// A contact's team (same email domain or added by hand; remove anyone) with
// a way to add a teammate (search the contacts or create one), and other
// contacts with the same name, which can be merged into this one.
function Connections({
  contact,
  contacts,
  links,
  onOpen,
  onLink,
  onCreated,
  onMerge,
}: {
  contact: Contact;
  contacts: Contact[];
  links: ContactLink[];
  onOpen: (c: Contact) => void;
  onLink: (link: ContactLink, on: boolean) => void;
  onCreated: (c: Contact) => void;
  onMerge: (other: Contact) => void;
}) {
  const { samePerson, sameTeam, linked, domain } = connectionsFor(contact, contacts, links);
  const [busy, setBusy] = useState(false);
  const pair = (other: string, kind: string): ContactLink => ({
    a: contact.id < other ? contact.id : other,
    b: contact.id < other ? other : contact.id,
    kind,
  });

  // Added by hand: the link goes. Same domain: marked "not on the team".
  async function removeTeammate(c: Contact) {
    setBusy(true);
    const byHand = linked.get(c.id) === "team";
    const res = byHand ? await linkContacts(contact.id, c.id, false) : await linkContacts(contact.id, c.id, true, "none");
    setBusy(false);
    if (!res.ok) window.alert(res.error ?? "Couldn't save.");
    else if (byHand) onLink(pair(c.id, "team"), false);
    else onLink(pair(c.id, "none"), true);
  }

  async function addTeammate(c: Contact) {
    setBusy(true);
    const res = await linkContacts(contact.id, c.id, true, "team");
    setBusy(false);
    if (!res.ok) window.alert(res.error ?? "Couldn't save.");
    else onLink(pair(c.id, "team"), true);
  }

  async function createNew(input: { email: string; first_name?: string; last_name?: string }) {
    setBusy(true);
    const res = await createTeammate(contact.id, input);
    setBusy(false);
    if (!res.ok || !res.contact) {
      window.alert(res.error ?? "Couldn't add them.");
      return false;
    }
    onCreated(res.contact);
    onLink(pair(res.contact.id, "team"), true);
    return true;
  }

  const name = (c: Contact) => (
    <button type="button" onClick={() => onOpen(c)} className="min-w-0 truncate text-left text-accent hover:underline">
      {contactName(c) || c.email}
      {contactName(c) && <span className="text-ink-faint"> &middot; {c.email}</span>}
    </button>
  );

  return (
    <div className="flex flex-col gap-3 border-t border-border px-3 py-2.5 text-sm">
      <div>
        <div className="text-xs font-semibold text-ink-soft">Team{domain ? ` (@${domain})` : ""}</div>
        {sameTeam.length ? (
          <ul className="mt-1 flex flex-col gap-1">
            {sameTeam.map((c) => (
              <li key={c.id} className="flex items-center gap-2">
                {name(c)}
                <button type="button" disabled={busy} onClick={() => removeTeammate(c)} className="ml-auto shrink-0 text-xs text-ink-faint underline">
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-xs text-ink-faint">None yet.</p>
        )}
        <AddTeammate
          contacts={contacts}
          taken={new Set([contact.id, ...sameTeam.map((c) => c.id)])}
          busy={busy}
          onPick={addTeammate}
          onCreate={createNew}
        />
      </div>
      {samePerson.length > 0 && (
        <div>
          <div className="text-xs font-semibold text-ink-soft">Same name: the same person?</div>
          <ul className="mt-1 flex flex-col gap-1">
            {samePerson.map((c) => (
              <li key={c.id} className="flex items-center gap-2">
                {name(c)}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onMerge(c)}
                  title="Their emails, tags, sources and notes come onto this contact"
                  className="ml-auto shrink-0 rounded-lg border border-accent px-2 py-0.5 text-xs font-semibold text-accent"
                >
                  Merge
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// Search the contacts by name or email and pick one, or, for an email
// that isn't a contact yet, create one with a name.
function AddTeammate({
  contacts,
  taken,
  busy,
  onPick,
  onCreate,
}: {
  contacts: Contact[];
  taken: Set<string>;
  busy: boolean;
  onPick: (c: Contact) => void;
  onCreate: (input: { email: string; first_name?: string; last_name?: string }) => Promise<boolean>;
}) {
  const [q, setQ] = useState("");
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const needle = q.trim().toLowerCase();
  const matches = needle
    ? contacts
        .filter((c) => !taken.has(c.id) && [c.email, contactName(c), c.company, ...c.emails].some((v) => v?.toLowerCase().includes(needle)))
        .slice(0, 6)
    : [];
  const isEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(needle);
  const exists = isEmail && contacts.some((c) => c.email.toLowerCase() === needle || c.emails.includes(needle));
  const reset = () => {
    setQ("");
    setFirst("");
    setLast("");
  };

  return (
    <div className="mt-1.5 flex flex-col gap-1.5">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add a teammate: search or type a new email" className={`${INPUT} py-1.5`} />
      {matches.length > 0 && (
        <ul className="flex flex-col rounded-lg border border-border bg-surface">
          {matches.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  onPick(c);
                  reset();
                }}
                className="w-full truncate px-3 py-1.5 text-left text-sm hover:bg-accent-soft/40"
              >
                {contactName(c) || c.email}
                {contactName(c) && <span className="text-ink-faint"> &middot; {c.email}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {isEmail && !exists && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-dashed border-border bg-surface p-2">
          <div className="flex gap-1.5">
            <input value={first} onChange={(e) => setFirst(e.target.value)} placeholder="First name" className={`${INPUT} min-w-0 flex-1 py-1.5`} />
            <input value={last} onChange={(e) => setLast(e.target.value)} placeholder="Last name" className={`${INPUT} min-w-0 flex-1 py-1.5`} />
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              if (await onCreate({ email: needle, first_name: first, last_name: last })) reset();
            }}
            className="self-start rounded-lg border border-accent px-3 py-1.5 text-xs font-semibold text-accent disabled:opacity-40"
          >
            Add {needle} as a new teammate
          </button>
        </div>
      )}
    </div>
  );
}

// Star icon: filled for the primary email.
function Star({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 3l2.8 5.9 6.2.8-4.5 4.3 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.7l6.2-.8z" />
    </svg>
  );
}
