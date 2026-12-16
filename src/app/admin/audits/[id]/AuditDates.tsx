"use client";

import { useState } from "react";
import { AUDIT_STATUSES, formatYmd, reportDue } from "@/lib/audits";

const INPUT =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent";
const LABEL = "text-sm font-medium text-ink";

// Status and the dates, two to a row: status and audit date, then the
// delivered date and the report due date (5 business days after the audit
// date, updated as it's picked).
export function StatusDates({
  initialStatus,
  initialAuditDate,
  initialDelivered,
}: {
  initialStatus: string;
  initialAuditDate: string;
  initialDelivered: string;
}) {
  const [auditDate, setAuditDate] = useState(initialAuditDate);
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:gap-x-6">
      <label className="flex min-w-0 flex-col gap-1.5">
        <span className={LABEL}>Status</span>
        <select name="status" defaultValue={initialStatus} className={INPUT}>
          {AUDIT_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex min-w-0 flex-col gap-1.5">
        <span className={LABEL}>Audit date</span>
        <input type="date" name="audit_date" value={auditDate} onChange={(e) => setAuditDate(e.target.value)} className={INPUT} />
      </label>
      <label className="flex min-w-0 flex-col gap-1.5">
        <span className={LABEL}>Delivered date</span>
        <input type="date" name="delivered_date" defaultValue={initialDelivered} className={INPUT} />
      </label>
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className={LABEL}>Report due</span>
        <span className="py-2 text-sm text-ink">{auditDate ? formatYmd(reportDue(auditDate)) : "Pick an audit date"}</span>
      </div>
    </div>
  );
}
