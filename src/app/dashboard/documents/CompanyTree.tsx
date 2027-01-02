"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { setUrlParam } from "@/lib/urlState";
import { CompanyUpload } from "./CompanyUpload";
import { addCompanyItem, deleteCompanyItem, orderCompanyItems, renameCompanyItem } from "./company-actions";

export type CompanyItem = {
  id: string;
  parent_id: string | null;
  kind: string;
  name: string;
  note: string;
  size_bytes: number | null;
  updated_at: string;
  sort_order: number;
  url: string | null;
};

const INPUT = "w-full rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";
const SAVE = "self-start rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-white";
const ICON_BTN = "flex h-7 w-7 items-center justify-center rounded-md text-ink-soft hover:bg-bg hover:text-ink";
const PANEL = "absolute z-30 mt-1 flex w-72 flex-col gap-2 rounded-xl border border-border bg-surface p-3 text-left shadow-lg";
const MENU_ITEM = "block w-full rounded-md px-3 py-1.5 text-left text-sm text-ink hover:bg-bg";

const size = (b: number | null) =>
  b == null ? "" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`;
const mdy = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric", timeZone: "America/New_York" });
const byOrder = (a: CompanyItem, b: CompanyItem) => a.sort_order - b.sort_order || a.name.localeCompare(b.name);

const svg = { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const Plus = () => (
  <svg {...svg}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);
const Pencil = () => (
  <svg {...svg} width={13} height={13}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);
const CopyIcon = () => (
  <svg {...svg}>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
  </svg>
);
const UploadIcon = () => (
  <svg {...svg}>
    <path d="M12 16V4M7 9l5-5 5 5" />
    <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
  </svg>
);
function KindIcon({ kind }: { kind: string }) {
  const common = { ...svg, width: 17, height: 17, strokeWidth: 1.8 };
  if (kind === "link")
    return (
      <svg {...common} className="shrink-0 text-accent">
        <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
        <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
      </svg>
    );
  if (kind === "folder")
    return (
      <svg {...common} className="shrink-0 text-accent">
        <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
      </svg>
    );
  return (
    <svg {...common} className={`shrink-0 ${kind === "placeholder" ? "text-ink-faint" : "text-ink-soft"}`} strokeDasharray={kind === "placeholder" ? "3 2" : undefined}>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
      <path d="M14 3v5h5" />
    </svg>
  );
}

// Files > Company: folders (open ones in the address, ?open=), each with its
// documents and placeholders indented under it. The + adds a folder,
// document, placeholder or linked doc; a folder's + adds to that folder. Documents and
// placeholders drag (by the bar on the left) to reorder or to move folders.
// Any open form closes on a click elsewhere.
export function CompanyTree({ items, initialOpen }: { items: CompanyItem[]; initialOpen: string[] }) {
  const router = useRouter();
  const [local, setLocal] = useState(items);
  const [prev, setPrev] = useState(items);
  if (items !== prev) {
    setPrev(items);
    setLocal(items);
  }
  const [open, setOpen] = useState(() => new Set(initialOpen));
  // The one form or menu showing, by key.
  const [pop, setPop] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; folder: string | null; before: string | null } | null>(null);

  useEffect(() => {
    if (!pop) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.(`[data-pop="${pop}"]`)) setPop(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPop(null);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [pop]);

  const folders = local.filter((r) => r.kind === "folder").sort(byOrder);
  const childrenOf = (id: string) => local.filter((r) => r.kind !== "folder" && r.parent_id === id).sort(byOrder);

  function toggle(id: string, to?: boolean) {
    const next = new Set(open);
    if (to ?? !next.has(id)) next.add(id);
    else next.delete(id);
    setOpen(next);
    setUrlParam("open", [...next].join(",") || null);
  }

  // Dragging by the bar: where it would land (before an item, or at the end
  // of a folder), found from what's under the pointer.
  function startDrag(e: React.PointerEvent, id: string) {
    e.preventDefault();
    setPop(null);
    let target: { folder: string | null; before: string | null } = { folder: null, before: null };
    setDrag({ id, ...target });
    const move = (ev: PointerEvent) => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY);
      const row = el?.closest<HTMLElement>("[data-item]");
      const folderEl = el?.closest<HTMLElement>("[data-folder]");
      if (row && row.dataset.item !== id) {
        const folder = row.dataset.parent!;
        const sibs = childrenOf(folder).filter((r) => r.id !== id);
        const rect = row.getBoundingClientRect();
        const at = sibs.findIndex((r) => r.id === row.dataset.item);
        const before = ev.clientY < rect.top + rect.height / 2 ? sibs[at]?.id : sibs[at + 1]?.id;
        target = { folder, before: before ?? null };
      } else if (folderEl && !row) {
        target = { folder: folderEl.dataset.folder!, before: null };
      } else if (!row) {
        target = { folder: null, before: null };
      }
      setDrag({ id, ...target });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setDrag(null);
      const { folder, before } = target;
      if (!folder) return;
      const ids = childrenOf(folder)
        .map((r) => r.id)
        .filter((x) => x !== id);
      const at = before ? ids.indexOf(before) : -1;
      ids.splice(at < 0 ? ids.length : at, 0, id);
      const moved = local.find((r) => r.id === id);
      if (moved?.parent_id === folder && childrenOf(folder).map((r) => r.id).join() === ids.join()) return;
      const place = new Map(ids.map((x, i) => [x, i + 1]));
      setLocal(local.map((r) => (place.has(r.id) ? { ...r, parent_id: folder, sort_order: place.get(r.id)! } : r)));
      if (!open.has(folder)) toggle(folder, true);
      orderCompanyItems(folder, ids).then(() => router.refresh());
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  const folderSelect = (defaultId?: string) => (
    <select name="parent_id" required defaultValue={defaultId ?? ""} className={INPUT} aria-label="Folder">
      <option value="" disabled>
        Pick a folder
      </option>
      {folders.map((f) => (
        <option key={f.id} value={f.id}>
          {f.name}
        </option>
      ))}
    </select>
  );

  const folderForm = (
    <form
      action={async (fd) => {
        await addCompanyItem(fd);
        setPop(null);
      }}
      className="contents"
    >
      <input type="hidden" name="kind" value="folder" />
      <input name="name" required autoFocus placeholder="Folder name" className={INPUT} />
      <button type="submit" className={SAVE}>
        Save
      </button>
    </form>
  );
  const linkForm = (folderId?: string) => (
    <form
      action={async (fd) => {
        await addCompanyItem(fd);
        const f = String(fd.get("parent_id") ?? "");
        if (f && !open.has(f)) toggle(f, true);
        setPop(null);
      }}
      className="contents"
    >
      <input type="hidden" name="kind" value="link" />
      <input name="name" required autoFocus placeholder="Name" className={INPUT} />
      <input name="url" type="url" required pattern="https://.*" placeholder="https://docs.google.com/…" className={INPUT} />
      {folderId ? <input type="hidden" name="parent_id" value={folderId} /> : folderSelect()}
      <input name="note" placeholder="Note (optional)" className={INPUT} />
      <button type="submit" className={SAVE}>
        Save
      </button>
    </form>
  );
  const placeholderForm = (folderId?: string) => (
    <form
      action={async (fd) => {
        await addCompanyItem(fd);
        const f = String(fd.get("parent_id") ?? "");
        if (f && !open.has(f)) toggle(f, true);
        setPop(null);
      }}
      className="contents"
    >
      <input type="hidden" name="kind" value="placeholder" />
      <input name="name" required autoFocus placeholder="Document name" className={INPUT} />
      {folderId ? <input type="hidden" name="parent_id" value={folderId} /> : folderSelect()}
      <input name="note" placeholder="Note (optional)" className={INPUT} />
      <button type="submit" className={SAVE}>
        Save
      </button>
    </form>
  );

  return (
    <div className="mt-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold text-ink">Company</h2>
        <div className="relative" data-pop={pop?.startsWith("new") ? pop : "new"}>
          <button
            type="button"
            onClick={() => setPop(pop?.startsWith("new") ? null : "new")}
            aria-label="Add a folder, document or placeholder"
            title="Add"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-ink-soft hover:border-accent hover:text-accent"
          >
            <Plus />
          </button>
          {pop === "new" && (
            <div className={`${PANEL} right-0 w-44 p-1.5`}>
              <button type="button" className={MENU_ITEM} onClick={() => setPop("new-folder")}>
                Folder
              </button>
              <button type="button" className={MENU_ITEM} onClick={() => setPop("new-doc")}>
                Document
              </button>
              <button type="button" className={MENU_ITEM} onClick={() => setPop("new-placeholder")}>
                Placeholder
              </button>
              <button type="button" className={MENU_ITEM} onClick={() => setPop("new-link")}>
                Linked Doc
              </button>
            </div>
          )}
          {pop === "new-folder" && <div className={`${PANEL} right-0`}>{folderForm}</div>}
          {pop === "new-placeholder" && (
            <div className={`${PANEL} right-0`}>{folders.length ? placeholderForm() : <p className="text-sm text-ink-soft">Add a folder first.</p>}</div>
          )}
          {pop === "new-link" && (
            <div className={`${PANEL} right-0`}>{folders.length ? linkForm() : <p className="text-sm text-ink-soft">Add a folder first.</p>}</div>
          )}
          {pop === "new-doc" && (
            <div className={`${PANEL} right-0`}>
              {folders.length ? <DocForm folders={folders} onDone={(f) => {
                    setPop(null);
                    if (!open.has(f)) toggle(f, true);
                  }} /> : <p className="text-sm text-ink-soft">Add a folder first.</p>}
            </div>
          )}
        </div>
      </div>

      <ul className={`mt-3 rounded-xl border border-border bg-surface ${drag ? "select-none" : ""}`}>
        {folders.map((f) => {
          const kids = childrenOf(f.id);
          const isOpen = open.has(f.id);
          const dropHere = drag?.folder === f.id;
          const shownKids = kids.filter((k) => k.id !== drag?.id || drag.folder === f.id || !drag.folder);
          return (
            <li key={f.id} data-folder={f.id} className={`border-b border-border-soft last:border-b-0 ${dropHere ? "bg-accent/5" : ""}`}>
              <div className="flex items-center gap-2 px-3 py-2">
                <button type="button" onClick={() => toggle(f.id)} aria-expanded={isOpen} className="flex min-w-0 items-center gap-2 text-left">
                  <svg {...svg} width={12} height={12} className={`shrink-0 text-ink-faint transition-transform ${isOpen ? "rotate-90" : ""}`}>
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                  <KindIcon kind="folder" />
                  <span className="truncate font-semibold text-ink">{f.name}</span>
                </button>
                <Rename item={f} pop={pop} setPop={setPop} />
                <span className="text-xs text-ink-faint">
                  {kids.length} item{kids.length === 1 ? "" : "s"}
                </span>
                <span className="flex-1" />
                <div className="relative" data-pop={pop?.startsWith(`in-${f.id}`) ? pop : `in-${f.id}`}>
                  <button
                    type="button"
                    onClick={() => setPop(pop?.startsWith(`in-${f.id}`) ? null : `in-${f.id}`)}
                    aria-label={`Add to ${f.name}`}
                    title="Add a document or placeholder"
                    className={ICON_BTN}
                  >
                    <Plus />
                  </button>
                  {pop === `in-${f.id}` && (
                    <div className={`${PANEL} right-0 w-44 p-1.5`}>
                      <button type="button" className={MENU_ITEM} onClick={() => setPop(`in-${f.id}-doc`)}>
                        Document
                      </button>
                      <button type="button" className={MENU_ITEM} onClick={() => setPop(`in-${f.id}-ph`)}>
                        Placeholder
                      </button>
                      <button type="button" className={MENU_ITEM} onClick={() => setPop(`in-${f.id}-link`)}>
                        Linked Doc
                      </button>
                    </div>
                  )}
                  {pop === `in-${f.id}-doc` && (
                    <div className={`${PANEL} right-0`}>
                      <DocForm folders={folders} folderId={f.id} onDone={() => {
                          setPop(null);
                          if (!isOpen) toggle(f.id, true);
                        }} />
                    </div>
                  )}
                  {pop === `in-${f.id}-ph` && <div className={`${PANEL} right-0`}>{placeholderForm(f.id)}</div>}
                  {pop === `in-${f.id}-link` && <div className={`${PANEL} right-0`}>{linkForm(f.id)}</div>}
                </div>
                <form action={deleteCompanyItem}>
                  <input type="hidden" name="id" value={f.id} />
                  <ConfirmDeleteButton size="sm" title={`Delete ${f.name} and everything in it`} />
                </form>
              </div>
              {(isOpen || dropHere) && (
                <ul className="pb-1.5">
                  {shownKids.map((r) => (
                    <li key={r.id} data-item={r.id} data-parent={f.id}>
                      {drag && dropHere && drag.before === r.id && <div className="ml-10 mr-3 h-0.5 rounded bg-accent" />}
                      <div className={`flex items-center gap-2 py-1.5 pl-7 pr-3 ${drag?.id === r.id ? "opacity-40" : ""}`}>
                        <span
                          onPointerDown={(e) => startDrag(e, r.id)}
                          title="Drag to move"
                          aria-label={`Move ${r.name}`}
                          className="flex h-7 w-5 shrink-0 cursor-grab touch-none items-center justify-center text-ink-faint hover:text-ink-soft active:cursor-grabbing"
                        >
                          <svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor" aria-hidden>
                            {[2, 7, 12].map((y) => (
                              <g key={y}>
                                <circle cx="2.5" cy={y} r="1.3" />
                                <circle cx="7.5" cy={y} r="1.3" />
                              </g>
                            ))}
                          </svg>
                        </span>
                        <KindIcon kind={r.kind} />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1">
                            {r.url ? (
                              <a href={r.url} target="_blank" rel="noopener noreferrer" className="truncate text-sm font-semibold text-ink hover:text-accent">
                                {r.name}
                              </a>
                            ) : (
                              <span className={`truncate text-sm ${r.kind === "placeholder" ? "text-ink-soft" : "font-semibold text-ink"}`}>{r.name}</span>
                            )}
                            <Rename item={r} pop={pop} setPop={setPop} />
                          </span>
                          <span className="block text-xs text-ink-faint">
                            {r.kind === "placeholder"
                              ? `To upload${r.note ? ` · ${r.note}` : ""}`
                              : r.kind === "link"
                                ? `Linked doc${r.note ? ` · ${r.note}` : ""}`
                              : `${size(r.size_bytes)} · ${mdy(r.updated_at)}${r.note ? ` · ${r.note}` : ""}`}
                          </span>
                        </span>
                        <span className="flex-1" />
                        {r.kind === "link" && r.url && <CopyLink url={r.url} />}
                        {r.kind === "placeholder" && (
                          <CompanyUpload parentId={f.id} placeholderId={r.id} title={`Upload ${r.name}`} label={<UploadIcon />} className={ICON_BTN} />
                        )}
                        <form action={deleteCompanyItem}>
                          <input type="hidden" name="id" value={r.id} />
                          <ConfirmDeleteButton size="sm" title={`Delete ${r.name}`} />
                        </form>
                      </div>
                    </li>
                  ))}
                  {drag && dropHere && drag.before === null && <li className="ml-10 mr-3 h-0.5 rounded bg-accent" />}
                  {shownKids.length === 0 && !dropHere && <li className="py-1.5 pl-16 text-xs text-ink-faint">Empty. Use its + to add a document or placeholder.</li>}
                </ul>
              )}
            </li>
          );
        })}
        {folders.length === 0 && <li className="px-4 py-6 text-sm text-ink-faint">Nothing here yet. Use the + to add a folder.</li>}
      </ul>
    </div>
  );
}

// The pencil beside a name: rename it (and its note).
function Rename({ item, pop, setPop }: { item: CompanyItem; pop: string | null; setPop: (p: string | null) => void }) {
  const key = `rename-${item.id}`;
  return (
    <span className="relative shrink-0" data-pop={key}>
      <button type="button" onClick={() => setPop(pop === key ? null : key)} title="Rename" aria-label={`Rename ${item.name}`} className={`${ICON_BTN} h-6 w-6`}>
        <Pencil />
      </button>
      {pop === key && (
        <form
          action={async (fd) => {
            await renameCompanyItem(fd);
            setPop(null);
          }}
          className={`${PANEL} left-0`}
        >
          <input type="hidden" name="id" value={item.id} />
          <input name="name" required autoFocus defaultValue={item.name} className={INPUT} aria-label="Name" />
          {item.kind === "link" && (
            <input name="url" type="url" required pattern="https://.*" defaultValue={item.url ?? ""} className={INPUT} aria-label="Link" />
          )}
          {item.kind !== "folder" && <input name="note" defaultValue={item.note} placeholder="Note (optional)" className={INPUT} aria-label="Note" />}
          <button type="submit" className={SAVE}>
            Save
          </button>
        </form>
      )}
    </span>
  );
}

// Adding a document: its folder, then the uploader.
function DocForm({ folders, folderId, onDone }: { folders: CompanyItem[]; folderId?: string; onDone: (folder: string) => void }) {
  const [folder, setFolder] = useState(folderId ?? "");
  return (
    <>
      {!folderId && (
        <select value={folder} onChange={(e) => setFolder(e.target.value)} className={INPUT} aria-label="Folder">
          <option value="" disabled>
            Pick a folder
          </option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      )}
      {folder ? (
        <CompanyUpload parentId={folder} label="Choose files to upload" className="block rounded-lg bg-accent px-3 py-1.5 text-center text-sm font-semibold text-white" onDone={() => onDone(folder)} />
      ) : (
        <p className="text-xs text-ink-faint">Pick the folder first.</p>
      )}
    </>
  );
}

// A linked doc's copy button: copies the link, with a moment's check mark.
function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {}
      }}
      title={copied ? "Copied" : "Copy the link"}
      aria-label="Copy the link"
      className={`${ICON_BTN} ${copied ? "text-success" : ""}`}
    >
      {copied ? (
        <svg {...svg}>
          <path d="m5 12 5 5 9-11" />
        </svg>
      ) : (
        <CopyIcon />
      )}
    </button>
  );
}
