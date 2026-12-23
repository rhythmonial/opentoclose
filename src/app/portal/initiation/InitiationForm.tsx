"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { submitInitiation } from "./actions";
import type { InitiationAnswer } from "@/lib/existingInitiation";

type Item = { key: string; label: string; text: string; list: string[]; pillar: string };

const prose =
  "text-sm leading-relaxed text-ink-soft [&_p]:mt-1.5 first:[&_p]:mt-0 [&_strong]:font-bold [&_strong]:text-ink [&_a]:font-semibold [&_a]:text-accent [&_a]:underline [&_ul]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5";

// Each pre-launch item with "Go ahead" or "Let's discuss". Sending it saves
// their answers and takes them to book their 1-on-1.
export function InitiationForm({
  accountId,
  items,
  initial,
  sample,
  isStaff,
}: {
  accountId: string | null;
  items: Item[];
  initial: Record<string, InitiationAnswer>;
  sample: boolean;
  isStaff: boolean;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState(initial);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const left = items.filter((t) => !answers[t.key]).length;
  const pillars = Array.from(new Set(items.map((t) => t.pillar)));

  const send = async () => {
    if (sample) return;
    if (left) return setError(`Please answer every item (${left} left).`);
    setSending(true);
    setError("");
    const r = await submitInitiation(accountId, answers);
    if (!r.ok) {
      setSending(false);
      return setError(r.error ?? "Something went wrong. Please try again.");
    }
    if (r.next?.startsWith("/")) router.push(r.next);
    else window.location.href = r.next ?? "/portal";
  };

  const choice = (key: string, value: InitiationAnswer, label: string) => {
    const on = answers[key] === value;
    return (
      <button
        type="button"
        aria-pressed={on}
        onClick={() => setAnswers({ ...answers, [key]: value })}
        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
          on
            ? value === "confirm"
              ? "border-success bg-success text-white"
              : "border-warning bg-warning-soft text-warning"
            : "border-border bg-surface text-ink-soft hover:border-accent hover:text-accent"
        }`}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {pillars.map((pillar) => (
        <section key={pillar} className="rounded-xl border border-border bg-surface p-5">
          <h2 className="font-display text-base font-bold text-ink">{pillar}</h2>
          <ul className="mt-3 flex flex-col divide-y divide-border-soft">
            {items
              .filter((t) => t.pillar === pillar)
              .map((t) => (
                <li key={t.key} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-ink">{t.label}</div>
                    {t.text && (
                      <div className={`mt-0.5 ${prose}`}>
                        <ReactMarkdown>{t.text}</ReactMarkdown>
                      </div>
                    )}
                    {t.list.length > 0 && (
                      <ul className="mt-1 list-disc pl-5 text-sm text-ink-soft">
                        {t.list.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {choice(t.key, "confirm", "Go ahead")}
                    {choice(t.key, "deny", "Let's discuss")}
                  </div>
                </li>
              ))}
          </ul>
        </section>
      ))}

      {items.length === 0 && (
        <p className="rounded-xl border border-border bg-surface p-5 text-sm text-ink-soft">
          There&rsquo;s nothing to confirm before we start. Send this and book your 1-on-1.
        </p>
      )}

      <div className="flex flex-col items-end gap-2">
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        <button
          type="button"
          disabled={sending || sample}
          onClick={send}
          className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {sample ? "Sending is off in the preview" : sending ? "Sending..." : isStaff ? "Save for the client" : "Send and book my 1-on-1"}
        </button>
        {!sample && left > 0 && <span className="text-xs text-ink-faint">{left} left to answer</span>}
      </div>
    </div>
  );
}
