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

const EyeIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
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
              <td className="whitespace-nowrap px-5 py-3.5 text-xs text-ink-faint">
                <div>Requested: {r.requested}</div>
                <div className="mt-1">Delivered: {r.delivered ?? "—"}</div>
              </td>
              <td className="px-5 py-3.5" onClick={stop}>
                {r.audit_date ? (
                  <div className="whitespace-nowrap text-xs text-ink-faint">Audit Date: {formatYmd(r.audit_date)}</div>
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
                  <Link href={`/admin/audits/${r.id}/report`} title="Edit the report" className="text-sm font-semibold text-accent hover:underline">
                    Report
                  </Link>
                  <a href={r.reportLink} target="_blank" rel="noopener noreferrer" title="View the report in a new tab" aria-label={`View the report for ${r.name} in a new tab`} className="text-ink-faint hover:text-accent">
                    <EyeIcon />
                  </a>
                </div>
                <div className="mt-1 flex items-center gap-1.5">
                  <Link href={`/admin/audits/${r.id}/presentation`} title="Edit the presentation" className="text-sm font-semibold text-accent hover:underline">
                    Presentation
                  </Link>
                  <a href={r.presentationLink} target="_blank" rel="noopener noreferrer" title="View the presentation in a new tab" aria-label={`View the presentation for ${r.name} in a new tab`} className="text-ink-faint hover:text-accent">
                    <EyeIcon />
                  </a>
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
