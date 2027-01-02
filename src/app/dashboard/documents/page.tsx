import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CompanySection } from "./CompanySection";
import { createClient } from "@/lib/supabase/server";
import { deleteLibraryDoc } from "./actions";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";

export const metadata: Metadata = { title: "Files | OTC Setup with Josie" };

type Row = {
  id: string;
  scope: string;
  state: string | null;
  brokerage: string | null;
  category: string | null;
  name: string;
  form_code: string | null;
  version: string | null;
  storage_path: string;
  page_count: number | null;
  blank_count: number;
  created_at: string;
};

// HQ > Files: Contracts (the library of blank forms, state association and
// brokerage, whose reviewed layouts get reused on new setups) and Company
// (your own documents). The tab is in the address (?view=).
export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ view?: string; folder?: string }> }) {
  const sp = await searchParams;
  const view = sp.view === "company" ? "company" : "contracts";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev") redirect("/dashboard");
  const tabs = (
    <nav className="mt-5 flex gap-6 border-b border-border">
      {(
        [
          ["contracts", "Contracts"],
          ["company", "Company"],
        ] as const
      ).map(([key, label]) => (
        <Link
          key={key}
          href={`/dashboard/documents?view=${key}`}
          className={`border-b-2 px-1 pb-2 text-sm font-semibold ${
            view === key ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
  if (view === "company") {
    return (
      <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
        <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">Files</h1>
        {tabs}
        <div className="max-w-4xl">
          <CompanySection folderId={sp.folder} />
        </div>
      </main>
    );
  }

  const { data } = await supabase
    .from("document_library")
    .select("id, scope, state, brokerage, category, name, form_code, version, storage_path, page_count, blank_count, created_at")
    .order("name");
  const rows = (data ?? []) as Row[];
  const { data: urls } =
    rows.length > 0
      ? await supabase.storage.from("contract-docs").createSignedUrls(
          rows.map((r) => r.storage_path),
          60 * 60,
        )
      : { data: [] };
  const urlByPath = new Map((urls ?? []).map((u) => [u.path, u.signedUrl] as const));

  // Usage: how many client contracts were built from each saved form.
  const groups = (scope: string, key: (r: Row) => string) => {
    const m = new Map<string, Row[]>();
    for (const r of rows.filter((x) => x.scope === scope)) {
      const k = key(r);
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  };
  const byState = groups("state", (r) => r.state ?? "?");
  const byBrokerage = groups("brokerage", (r) => r.brokerage ?? "?");

  const table = (list: Row[]) => (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-ink-faint">
          <th className="py-1.5 pr-3 font-semibold">Form</th>
          <th className="py-1.5 pr-3 font-semibold">Code</th>
          <th className="py-1.5 pr-3 font-semibold">Version</th>
          <th className="py-1.5 pr-3 font-semibold">Category</th>
          <th className="py-1.5 pr-3 font-semibold">Pages</th>
          <th className="py-1.5 pr-3 font-semibold">Fields</th>
          <th className="py-1.5" />
        </tr>
      </thead>
      <tbody>
        {list.map((r) => (
          <tr key={r.id} className="border-t border-border-soft">
            <td className="py-2 pr-3 font-semibold text-ink">{r.name}</td>
            <td className="py-2 pr-3 text-ink-soft">{r.form_code ?? "—"}</td>
            <td className="py-2 pr-3 text-ink-soft">{r.version ?? "—"}</td>
            <td className="py-2 pr-3 text-ink-soft">{r.category ?? "—"}</td>
            <td className="py-2 pr-3 text-ink-soft">{r.page_count ?? "—"}</td>
            <td className="py-2 pr-3 text-ink-soft">{r.blank_count}</td>
            <td className="py-2 text-right">
              <span className="flex items-center justify-end gap-3">
                {urlByPath.get(r.storage_path) && (
                  <a
                    href={urlByPath.get(r.storage_path) ?? undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-accent"
                  >
                    Open PDF
                  </a>
                )}
                <form action={deleteLibraryDoc}>
                  <input type="hidden" name="id" value={r.id} />
                  <ConfirmSubmitButton
                    confirmMessage={`Remove "${r.name}" from the library? Setups that already used it keep their layout.`}
                    className="text-xs font-semibold text-danger"
                  >
                    Remove
                  </ConfirmSubmitButton>
                </form>
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const section = (title: string, sub: string, list: [string, Row[]][]) => (
    <section className="mt-8">
      <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
      <p className="text-xs text-ink-faint">{sub}</p>
      {list.length === 0 ? (
        <p className="mt-3 text-sm text-ink-soft">Nothing saved yet.</p>
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          {list.map(([key, items]) => (
            <details key={key} className="rounded-xl border border-border bg-surface">
              <summary className="flex cursor-pointer items-baseline justify-between gap-3 px-5 py-3.5">
                <span className="text-[15px] font-bold text-ink">{key}</span>
                <span className="text-xs text-ink-faint">
                  {items.length} form{items.length === 1 ? "" : "s"}
                </span>
              </summary>
              <div className="overflow-x-auto border-t border-border-soft px-5 py-3">{table(items)}</div>
            </details>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">Files</h1>
      {tabs}
      <p className="mt-4 text-sm text-ink-soft">
        Blank forms you have already set up. Save a client&apos;s reviewed contract from their page (Contract
        Documents &rsaquo; Save to library), then apply it to other setups in the same state or brokerage.
      </p>
      {section("State association forms", "Kept once per state.", byState)}
      {section("Brokerage forms", "Reused for other setups in the same brokerage.", byBrokerage)}
    </main>
  );
}
