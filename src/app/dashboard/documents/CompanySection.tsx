import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { CompanyUpload } from "./CompanyUpload";
import { addCompanyItem, deleteCompanyItem, renameCompanyItem } from "./company-actions";

const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";
const SMALL = "rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-ink-soft hover:text-ink";
const size = (b: number | null) =>
  b == null ? "" : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`;
const mdy = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric", timeZone: "America/New_York" });

function Icon({ kind }: { kind: string }) {
  const common = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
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

// Files > Company: your own documents in folders (?folder=), with
// placeholders for ones still to upload.
export async function CompanySection({ folderId }: { folderId?: string }) {
  const supabase = await createClient();
  const { data } = await supabase.from("company_files").select("*").order("name");
  const all = data ?? [];
  const byId = new Map(all.map((r) => [r.id, r]));
  const folder = folderId && byId.get(folderId)?.kind === "folder" ? byId.get(folderId)! : null;
  const trail: (typeof all)[number][] = [];
  for (let f = folder; f; f = f.parent_id ? (byId.get(f.parent_id) ?? null) : null) trail.unshift(f);
  const here = all.filter((r) => r.parent_id === (folder?.id ?? null));
  const order = { folder: 0, placeholder: 1, file: 2 } as Record<string, number>;
  here.sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name));
  const files = here.filter((r) => r.kind === "file" && r.storage_path);
  const { data: urls } = files.length
    ? await supabase.storage.from("company-files").createSignedUrls(files.map((r) => r.storage_path!), 60 * 60)
    : { data: [] };
  const urlOf = new Map((urls ?? []).map((u) => [u.path, u.signedUrl] as const));
  const inside = (id: string) => all.filter((r) => r.parent_id === id).length;
  const href = (id: string | null) => (id ? `/dashboard/documents?view=company&folder=${id}` : "/dashboard/documents?view=company");
  const addForm = (kind: "folder" | "placeholder", label: string, placeholder: string) => (
    <details className="relative">
      <summary className={`${SMALL} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>{label}</summary>
      <form action={addCompanyItem} className="absolute left-0 z-20 mt-1 flex w-72 flex-col gap-2 rounded-xl border border-border bg-surface p-3 shadow-lg">
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="parent_id" value={folder?.id ?? ""} />
        <input name="name" required autoFocus placeholder={placeholder} className={INPUT} />
        {kind === "placeholder" && <input name="note" placeholder="Note (optional)" className={INPUT} />}
        <button type="submit" className="self-start rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-white">
          Add
        </button>
      </form>
    </details>
  );

  return (
    <div className="mt-5">
      <nav className="flex flex-wrap items-center gap-1 text-sm">
        <Link href={href(null)} className={folder ? "text-accent hover:underline" : "font-semibold text-ink"}>
          Company
        </Link>
        {trail.map((f, i) => (
          <span key={f.id} className="flex items-center gap-1">
            <span className="text-ink-faint">/</span>
            {i === trail.length - 1 ? (
              <span className="font-semibold text-ink">{f.name}</span>
            ) : (
              <Link href={href(f.id)} className="text-accent hover:underline">
                {f.name}
              </Link>
            )}
          </span>
        ))}
      </nav>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {addForm("folder", "+ Folder", "Folder name")}
        {addForm("placeholder", "+ Placeholder", "Document name")}
        <CompanyUpload parentId={folder?.id ?? null} label="Upload files" />
      </div>

      <ul className="mt-4 divide-y divide-border-soft rounded-xl border border-border bg-surface">
        {here.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
            <Icon kind={r.kind} />
            <span className="min-w-0 flex-1">
              {r.kind === "folder" ? (
                <Link href={href(r.id)} className="font-semibold text-ink hover:text-accent">
                  {r.name}
                </Link>
              ) : r.kind === "file" && urlOf.get(r.storage_path!) ? (
                <a href={urlOf.get(r.storage_path!) ?? undefined} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink hover:text-accent">
                  {r.name}
                </a>
              ) : (
                <span className={r.kind === "placeholder" ? "text-ink-soft" : "font-semibold text-ink"}>{r.name}</span>
              )}
              <span className="block text-xs text-ink-faint">
                {r.kind === "folder"
                  ? `${inside(r.id)} item${inside(r.id) === 1 ? "" : "s"}`
                  : r.kind === "placeholder"
                    ? `To upload${r.note ? ` · ${r.note}` : ""}`
                    : `${size(r.size_bytes)} · ${mdy(r.updated_at)}${r.note ? ` · ${r.note}` : ""}`}
              </span>
            </span>
            {r.kind === "placeholder" && (
              <CompanyUpload
                parentId={r.parent_id}
                placeholderId={r.id}
                className="rounded-lg bg-accent px-3 py-1 text-xs font-semibold text-white"
              />
            )}
            <details className="relative">
              <summary
                title="Rename"
                aria-label={`Rename ${r.name}`}
                className="flex h-7 w-7 cursor-pointer list-none items-center justify-center rounded-md text-ink-soft hover:bg-bg hover:text-ink [&::-webkit-details-marker]:hidden"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
                </svg>
              </summary>
              <form action={renameCompanyItem} className="absolute right-0 z-20 mt-1 flex w-72 flex-col gap-2 rounded-xl border border-border bg-surface p-3 shadow-lg">
                <input type="hidden" name="id" value={r.id} />
                <input name="name" required defaultValue={r.name} className={INPUT} aria-label="Name" />
                {r.kind !== "folder" && <input name="note" defaultValue={r.note} placeholder="Note (optional)" className={INPUT} aria-label="Note" />}
                <button type="submit" className="self-start rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-white">
                  Save
                </button>
              </form>
            </details>
            <form action={deleteCompanyItem}>
              <input type="hidden" name="id" value={r.id} />
              <ConfirmDeleteButton size="sm" title={r.kind === "folder" ? `Delete ${r.name} and everything in it` : `Delete ${r.name}`} />
            </form>
          </li>
        ))}
        {here.length === 0 && (
          <li className="px-4 py-6 text-sm text-ink-faint">
            {folder ? "This folder is empty." : "Nothing here yet. Add a folder, a placeholder for a document you still need, or upload files."}
          </li>
        )}
      </ul>
    </div>
  );
}
