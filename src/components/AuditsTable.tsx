"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AUDIT_STATUSES, formatYmd, reportDue } from "@/lib/audits";
import { quickUpdateAudit } from "@/app/admin/audits/actions";

export type AuditRow = {
  id: string;
  name: string;
  team_name: string;
  // When they requested it, already as an Eastern date ("Nov 20, 2026").
  requested: string;
  audit_date: string | null;
  status: string;
  paid: boolean;
  // When it was delivered ("Mon, Dec 7, 2026"), or null.
  delivered: string | null;
  reportComplete: boolean;
  // The client's report and presentation links (their saved links, or the
  // standard ones).
  reportLink: string;
  presentationLink: string;
};

const PencilIcon = () => (
  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
  </svg>
);

// Staff (Clients page): audits still in play. Each row's audit date and
// status save as they're picked; clicking anywhere else opens its page.
export function AuditsTable({
  rows: initial,
  emptyText = "No audits waiting.",
}: {
  rows: AuditRow[];
  emptyText?: string;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);

  async function save(row: AuditRow, patch: { status?: string; audit_date?: string }) {
    setRows((all) => all.map((r) => (r.id === row.id ? { ...r, ...patch } : r)));
    const res = await quickUpdateAudit(row.id, patch);
    if (!res.ok) window.alert(res.error ?? "Couldn't save.");
    router.refresh();
  }

  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div className="mt-4 min-w-0 overflow-x-auto rounded-xl border border-border bg-surface">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead>
          <tr className="border-b border-border-soft bg-bg font-caption text-xs font-bold uppercase tracking-wide text-ink-faint">
            <th className="px-5 py-3">Name</th>
            <th className="px-5 py-3">Requested &amp; delivered</th>
            <th className="px-5 py-3">Audit &amp; report due</th>
            <th className="px-5 py-3">Report &amp; presentation</th>
            <th className="px-5 py-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={5} className="px-5 py-4 text-ink-faint">
                {emptyText}
              </td>
            </tr>
          )}
          {rows.map((r) => (
            <tr
              key={r.id}
              onClick={() => router.push(`/admin/audits/${r.id}`)}
              className="cursor-pointer border-b border-border-soft align-top last:border-0 hover:bg-bg"
            >
              <td className="px-5 py-3.5">
                {/* The name always on one line; the team wraps under it. */}
                <div className="whitespace-nowrap font-semibold text-ink">{r.name}</div>
                <div className="max-w-[16rem] text-xs text-ink-faint">{r.team_name}</div>
              </td>
              <td className="whitespace-nowrap px-5 py-3.5 text-ink-soft">
                <div>
                  <span className="text-xs text-ink-faint">Requested: </span>
                  {r.requested}
                </div>
                <div className={`text-xs font-semibold ${r.paid ? "text-success" : "text-danger"}`}>
                  {r.paid ? "Paid" : "Not paid"}
                </div>
                <div className="mt-1.5">
                  <span className="text-xs text-ink-faint">Delivered: </span>
                  {r.delivered ?? "—"}
                </div>
              </td>
              <td className="px-5 py-3.5" onClick={stop}>
                {r.audit_date ? (
                  <div className="whitespace-nowrap text-ink-soft">
                    <span className="text-xs text-ink-faint">Audit Date: </span>
                    {formatYmd(r.audit_date)}
                  </div>
                ) : (
                  <input
                    type="date"
                    value=""
                    onChange={(e) => save(r, { audit_date: e.target.value })}
                    aria-label={`Audit date for ${r.name}`}
                    className="rounded-md border border-border bg-bg px-2 py-1 text-sm text-ink"
                  />
                )}
                <div className="mt-1 whitespace-nowrap text-xs text-ink-faint">
                  Report due: {formatYmd(reportDue(r.audit_date))}
                </div>
              </td>
              <td className="whitespace-nowrap px-5 py-3.5" onClick={stop}>
                <div className="flex items-center gap-1.5">
                  <a href={r.reportLink} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-accent hover:underline">
                    Report
                  </a>
                  <Link href={`/admin/audits/${r.id}/report`} title="Edit the report" aria-label={`Edit the report for ${r.name}`} className="text-ink-faint hover:text-accent">
                    <PencilIcon />
                  </Link>
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <a href={r.presentationLink} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-accent hover:underline">
                    Presentation
                  </a>
                  <Link href={`/admin/audits/${r.id}/presentation`} title="Edit the presentation" aria-label={`Edit the presentation for ${r.name}`} className="text-ink-faint hover:text-accent">
                    <PencilIcon />
                  </Link>
                </div>
              </td>
              <td className="px-5 py-3" onClick={stop}>
                <select
                  value={r.status}
                  onChange={(e) => save(r, { status: e.target.value })}
                  aria-label={`Status for ${r.name}`}
                  className="rounded-md border border-border bg-bg px-2 py-1 text-sm text-ink"
                >
                  {AUDIT_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
