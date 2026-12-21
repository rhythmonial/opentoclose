"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { type AuditReport } from "@/lib/auditReport";
import { createReportLink, saveAuditReport } from "../../actions";
import { ChecklistFields } from "./ChecklistFields";
import type { ChecklistStep } from "@/lib/auditChecklist";

export function ReportForm({
  id,
  name,
  team,
  auditDate,
  initialDelivered,
  videoLink,
  initial,
  initialComplete,
  initialReportLinked,
  checklist,
}: {
  id: string;
  name: string;
  team: string;
  auditDate: string;
  // Its delivered date ("Mon, Dec 7, 2026"): the day it was first printed.
  initialDelivered: string | null;
  videoLink: string | null;
  initial: AuditReport;
  initialComplete: boolean;
  // Create Report has put the report's link on the audit.
  initialReportLinked: boolean;
  // The audit checklist with Audit Setups' edits.
  checklist: ChecklistStep[];
}) {
  const [report, setReport] = useState(initial);
  const [complete, setComplete] = useState(initialComplete);
  const [status, setStatus] = useState<"saving" | "saved" | "error" | "changed" | null>(null);
  const delivered = initialDelivered;

  // Create Presentation: saves it as complete, then opens the presentation
  // builder in a new window, to add the screenshots and assign the report's
  // items to slides. The delivery date is set there.
  // Create Report: saves it as complete and puts its client link in the
  // audit's Report link field.
  const [reportNote, setReportNote] = useState<string | null>(null);
  const [reportLinked, setReportLinked] = useState(initialReportLinked);
  async function createReport() {
    setComplete(true);
    await save(true, true);
    const res = await createReportLink(id);
    setReportNote(res.ok ? "Report link added to the audit" : (res.error ?? "Couldn't add the report link."));
    if (res.ok) setReportLinked(true);
  }

  async function runReport() {
    // Opened now, while it's still the click, so it isn't blocked as a popup.
    const tab = window.open("", "_blank");
    setComplete(true);
    await save(true, true);
    const url = `/admin/audits/${id}/presentation`;
    if (tab) tab.location.href = url;
    else window.open(url, "_blank");
  }

  // The latest report and a count of edits, so a save sends what's on the
  // page and an edit made while it saves still gets saved after.
  const latest = useRef(report);
  const edits = useRef(0);
  const setCheck = (key: string, value: string | boolean | string[]) => {
    setReport((r) => {
      const next = { ...r, checklist: { ...r.checklist, [key]: value } };
      latest.current = next;
      return next;
    });
    edits.current += 1;
    setStatus("changed");
  };
  // Clears every answer to start the checklist over (and un-completes it).
  function refreshForm() {
    if (!window.confirm("Clear every answer on this checklist and start fresh? This can't be undone.")) return;
    const next = { ...latest.current, checklist: {} };
    latest.current = next;
    setReport(next);
    edits.current += 1;
    setComplete(false);
    void save(false);
  }
  // Saves on its own a moment after the last change.
  useEffect(() => {
    if (status !== "changed") return;
    const t = window.setTimeout(() => void save(), 1500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report, status]);
  // `manual`: the Save button, which says why if it can't save (an autosave
  // just shows "Couldn't save" up top, so it never interrupts typing).
  async function save(nextComplete = complete, manual = false) {
    const at = edits.current;
    setStatus("saving");
    const res = await saveAuditReport(id, latest.current, nextComplete);
    if (edits.current !== at) setStatus("changed");
    else setStatus(res.ok ? "saved" : "error");
    if (!res.ok && manual) window.alert(res.error ?? "Couldn't save.");
  }


  return (
    <main className="flex flex-1 justify-center bg-bg px-4 py-8 print:bg-white print:p-0">
      {/* No page margin, so the browser leaves off its own header and footer
          (date, title, web address, page number); the report pads itself on
          every page instead. */}
      <style>{`@page { margin: 0; } @media print { body { background: white; } * { -webkit-print-color-adjust: exact; print-color-adjust: exact; } .report-page { padding: 0.6in; -webkit-box-decoration-break: clone; box-decoration-break: clone; } }`}</style>
      <div className="w-full max-w-3xl">
        {/* Controls (not printed). */}
        <div className="sticky top-0 z-10 -mx-4 mb-4 flex flex-wrap items-center justify-between gap-3 bg-bg/95 px-4 py-3 backdrop-blur print:hidden">
          <Link href={`/admin/audits/${id}`} className="text-sm font-medium text-accent">
            &larr; Back to the audit
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-ink-faint">
              {status === "saving"
                ? "Saving…"
                : status === "saved"
                  ? "Saved"
                  : status === "changed"
                    ? "Unsaved changes"
                    : status === "error"
                      ? "Couldn't save"
                      : ""}
            </span>
            <button
              type="button"
              onClick={refreshForm}
              title="Refresh form (clear every answer)"
              aria-label="Refresh form"
              className="rounded-lg p-2 text-danger hover:bg-danger/10"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
                <path d="M21 3v5h-5" />
                <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
                <path d="M3 21v-5h5" />
              </svg>
            </button>
            {/* Red with unsaved changes, blue once saved. */}
            <button
              type="button"
              onClick={() => save(complete, true)}
              title={status === "changed" || status === "error" ? "Save (unsaved changes)" : "Save"}
              aria-label="Save"
              className={`rounded-lg p-2 ${status === "changed" || status === "error" ? "text-danger hover:bg-danger/10" : "text-accent hover:bg-accent-soft/40"}`}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
                <path d="M7 3v5h8V3" />
                <rect x="7" y="13" width="10" height="8" rx="1" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => void createReport()}
              title={
                reportLinked
                  ? "Report created. Click again to save the latest answers."
                  : "Marks the report complete and adds its client link to the audit's Report link field"
              }
              className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white ${reportLinked ? "bg-success" : "bg-danger"}`}
            >
              {reportLinked && (
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12l5 5L20 7" />
                </svg>
              )}
              Create Report
            </button>
            {/* Marks the report complete (its client link works from then on). */}
            <button
              type="button"
              onClick={() => void runReport()}
              title={
                complete
                  ? "Saves the latest answers and opens the presentation builder"
                  : "Marks the report complete and delivered, and opens the presentation builder in a new window"
              }
              className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white ${complete ? "bg-success" : "bg-danger"}`}
            >
              {complete && (
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12l5 5L20 7" />
                </svg>
              )}
              Create Presentation
            </button>
          </div>
        </div>

        {reportNote && <p className="mb-2 text-sm font-semibold text-success print:hidden">{reportNote}</p>}
        <p className="mb-3 text-xs text-ink-faint print:hidden">
          Work through each step as you audit. Changes save on their own; text boxes take Markdown (
          <code>- bullets</code>, <code>**bold**</code>). Create Presentation when you&rsquo;re done; download the PDF from the audit page.
        </p>

        {/* The report. */}
        <article className="report-page rounded-xl border border-border bg-surface p-6 sm:p-8 print:rounded-none print:border-0">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-navy pb-4">
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-10 w-10 shrink-0" />
              <div>
                <div className="font-display text-lg font-bold leading-tight text-navy">OTC Setup with Josie</div>
                <div className="text-xs text-ink-faint">Rhythmonial, LLC (formerly TC Optimize)</div>
              </div>
            </div>
            <div className="text-right">
              <div className="font-display text-2xl font-bold text-navy">OTC Audit Report</div>
            </div>
          </header>

          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            <div>
              <dt className="font-caption text-[10px] font-semibold uppercase tracking-wide text-ink-faint">Prepared for</dt>
              <dd className="text-ink">
                {name} <span className="text-ink-soft">({team})</span>
              </dd>
            </div>
            <div>
              <dt className="font-caption text-[10px] font-semibold uppercase tracking-wide text-ink-faint">Audit date</dt>
              <dd className="text-ink">{auditDate}</dd>
            </div>
            <div>
              <dt className="font-caption text-[10px] font-semibold uppercase tracking-wide text-ink-faint">Delivered</dt>
              <dd className="text-ink">{delivered ?? "When downloaded"}</dd>
            </div>
          </dl>
          {videoLink && (
            <p className="mt-3 rounded-lg bg-accent-soft/50 px-3 py-2 text-sm text-navy">
              <span className="font-semibold">Your slideshow walkthrough:</span>{" "}
              <a href={videoLink} className="break-all underline">
                {videoLink}
              </a>
            </p>
          )}

        </article>

        <div className="mt-6">
          <ChecklistFields values={report.checklist} onChange={setCheck} checklist={checklist} />
        </div>
      </div>
    </main>
  );
}
