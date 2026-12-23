"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { BuiltCheckbox } from "@/components/NewFieldName";
import { setReportNote, setReportSkip, setSetupCheck } from "@/app/configurator/_setup/actions";

const STEP_KEY = "report_checklist";
const prose = `text-sm leading-relaxed text-ink-soft [&_p]:mt-1.5 first:[&_p]:mt-0 [&_strong]:font-bold [&_strong]:text-ink
  [&_em]:italic [&_a]:font-semibold [&_a]:text-accent [&_a]:underline [&_ul]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5`;
const iconBtn = "flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border text-ink-faint hover:text-ink";

// One to-do on the Report Checklist: its box (ticked by hand, or done by
// itself once its section is complete), and for staff a trash icon that
// strikes it off the plan and a note icon that opens a note under it.
export function ReportTodoItem({
  accountId,
  isStaff,
  todo,
  autoDone,
  answer,
  initialChecked,
  initialSkipped,
  initialNote,
}: {
  accountId: string;
  isStaff: boolean;
  todo: { key: string; label: string; text: string; list: string[]; noApproval: boolean; instructions?: string };
  autoDone: string | null;
  // Their Setup Initiation answer for a pre-launch item (staff view).
  answer?: "confirm" | "deny";
  initialChecked: boolean;
  initialSkipped: boolean;
  initialNote: string;
}) {
  const router = useRouter();
  const [checked, setChecked] = useState(initialChecked);
  const [skipped, setSkipped] = useState(initialSkipped);
  const [note, setNote] = useState(initialNote);
  const [saved, setSaved] = useState(initialNote);
  const [noteOpen, setNoteOpen] = useState(false);
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");

  const toggleCheck = async () => {
    const next = !checked;
    setChecked(next);
    await setSetupCheck(isStaff ? accountId : null, STEP_KEY, todo.key, next);
    router.refresh();
  };
  const toggleSkip = async () => {
    const next = !skipped;
    setSkipped(next);
    const r = await setReportSkip(accountId, todo.key, next);
    if (!r.ok) setSkipped(!next);
    router.refresh();
  };
  const saveNote = async () => {
    if (note === saved) return;
    setStatus("saving");
    const r = await setReportNote(accountId, todo.key, note);
    if (r.ok) {
      setSaved(note);
      setStatus("saved");
    } else setStatus("error");
  };

  const showNote = noteOpen || (!isStaff ? saved.trim() !== "" : note.trim() !== "");

  return (
    <li className={`flex gap-2.5 ${skipped ? "opacity-60" : ""}`}>
      <span className="pt-0.5">
        {skipped ? (
          <span className="block h-4 w-4 rounded border border-border bg-border-soft" title="Not part of the plan" />
        ) : autoDone ? (
          <span
            title={`Done: ${autoDone} is complete`}
            className="flex h-4 w-4 items-center justify-center rounded border border-success bg-success text-[10px] font-bold text-white"
          >
            &#10003;
          </span>
        ) : (
          <BuiltCheckbox built={checked} label={todo.label} onToggle={toggleCheck} />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className={`text-sm font-semibold text-ink ${skipped ? "line-through" : ""}`}>
            {todo.label}
            {isStaff && todo.noApproval && answer !== "deny" && (
              <span
                title="Pre-launch: we can do this without affecting their work"
                className="ml-2 rounded-full bg-gold px-2 py-0.5 align-middle font-caption text-[10px] font-bold text-navy"
              >
                Pre-launch
              </span>
            )}
            {isStaff && answer && (
              <span
                title={answer === "confirm" ? "They said go ahead on their Setup Initiation" : "They want to discuss this at the 1-on-1"}
                className={`ml-1.5 rounded-full px-2 py-0.5 align-middle text-[10px] font-semibold ${
                  answer === "confirm" ? "bg-success-soft text-success" : "bg-warning-soft text-warning"
                }`}
              >
                {answer === "confirm" ? "Go ahead" : "Discuss"}
              </span>
            )}
          </div>
          {isStaff && (
            <span className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={toggleSkip}
                title={skipped ? "Put it back on the plan" : "Not doing this: strike it off the plan"}
                aria-label={skipped ? `Put ${todo.label} back on the plan` : `Strike ${todo.label} off the plan`}
                className={`${iconBtn} ${skipped ? "border-accent text-accent" : "hover:border-danger hover:text-danger"}`}
              >
                {skipped ? (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                    <path d="M3 3v5h5" />
                  </svg>
                ) : (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M3 6h18" />
                    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                  </svg>
                )}
              </button>
              <button
                type="button"
                onClick={() => setNoteOpen(!noteOpen)}
                title={showNote ? "Hide the note" : "Add a note"}
                aria-label={`Note on ${todo.label}`}
                className={`${iconBtn} ${note.trim() ? "border-accent text-accent" : "hover:border-accent hover:text-accent"}`}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
                  <path d="M14 3v6h6M8 13h8M8 17h5" />
                </svg>
              </button>
            </span>
          )}
        </div>
        {todo.text && (
          <div className={`mt-0.5 ${prose} ${skipped ? "line-through" : ""}`}>
            <ReactMarkdown>{todo.text}</ReactMarkdown>
          </div>
        )}
        {todo.list.length > 0 && (
          <ul className={`mt-1 list-disc pl-5 text-sm text-ink-soft ${skipped ? "line-through" : ""}`}>
            {todo.list.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        )}
        {isStaff && todo.instructions && (
          <details className="mt-1.5 rounded-lg bg-bg px-3 py-1.5">
            <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Setup instructions</summary>
            <div className={`mt-1 ${prose} [&_ol]:mt-1.5 [&_ol]:list-decimal [&_ol]:pl-5`}>
              <ReactMarkdown>{todo.instructions}</ReactMarkdown>
            </div>
          </details>
        )}
        {skipped && <div className="mt-0.5 text-[11px] font-semibold text-ink-faint">Not part of the plan</div>}
        {!skipped && autoDone && <div className="mt-0.5 text-[11px] font-semibold text-success">Done in {autoDone}</div>}
        {showNote &&
          (isStaff ? (
            <div className="mt-2">
              <textarea
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setStatus("");
                }}
                onBlur={saveNote}
                rows={2}
                placeholder="Notes for this item"
                className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent"
              />
              <div className="mt-0.5 h-4 text-[11px] text-ink-faint">
                {status === "saving" ? "Saving..." : status === "saved" ? "Saved \u2713" : status === "error" ? "Couldn't save. Try again." : ""}
              </div>
            </div>
          ) : (
            <div className="mt-2 whitespace-pre-wrap rounded-lg border border-border-soft bg-bg px-3 py-2 text-sm text-ink">{saved}</div>
          ))}
      </div>
    </li>
  );
}
