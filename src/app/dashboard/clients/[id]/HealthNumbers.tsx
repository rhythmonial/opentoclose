"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setHealthNumber } from "@/app/configurator/_setup/actions";
import { healthStart, type HealthField } from "@/lib/healthNumbers";

const cell = "w-full min-w-0 rounded-md border border-border bg-bg px-2 py-1 text-sm text-ink outline-none focus:border-accent";

// Health Analysis: the audit's health numbers, with Start filled in first
// and End once the setup's done. Each saves when you leave the box.
export function HealthNumbers({
  accountId,
  fields,
  initial,
}: {
  accountId: string;
  fields: HealthField[];
  initial: Record<string, string>;
}) {
  const router = useRouter();
  // Start boxes open with the audit's numbers until one is entered.
  const shown = (f: HealthField, which: "start" | "end", from: Record<string, string>) =>
    which === "start" ? healthStart(f, from) : (from[`end:${f.key}`] ?? "");
  const [values, setValues] = useState(() =>
    Object.fromEntries(fields.flatMap((f) => (["start", "end"] as const).map((w) => [`${w}:${f.key}`, shown(f, w, initial)]))),
  );
  const [error, setError] = useState("");

  const save = async (f: HealthField, which: "start" | "end", value: string) => {
    if (shown(f, which, initial).trim() === value.trim()) return;
    const r = await setHealthNumber(accountId, f.key, which, value);
    if (!r.ok) return setError(r.error ?? "Couldn't save.");
    setError("");
    router.refresh();
  };

  const box = (f: HealthField, which: "start" | "end") => {
    const id = `${which}:${f.key}`;
    const props = {
      value: values[id] ?? "",
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => setValues({ ...values, [id]: e.target.value }),
      onBlur: (e: React.FocusEvent<HTMLInputElement>) => save(f, which, e.target.value),
      "aria-label": `${f.label} ${which}`,
      className: cell,
    };
    return f.options.length ? (
      <>
        <input {...props} list={`health-${f.key}`} autoComplete="off" />
        <datalist id={`health-${f.key}`}>
          {f.options.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      </>
    ) : (
      <input {...props} inputMode="decimal" placeholder={f.percent ? "%" : ""} />
    );
  };

  return (
    <div>
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
            <th className="py-1.5 pr-3">Field</th>
            <th className="py-1.5 pr-3">Audit</th>
            <th className="w-28 py-1.5 pr-3">Start</th>
            <th className="w-28 py-1.5">End</th>
          </tr>
        </thead>
        <tbody>
          {fields.map((f) => (
            <tr key={f.key} className="border-t border-border-soft">
              <td className="py-1.5 pr-3 font-semibold text-ink">{f.label}</td>
              <td className="py-1.5 pr-3 text-ink-soft">{f.audit ? `${f.audit}${f.percent ? "%" : ""}` : "—"}</td>
              <td className="py-1.5 pr-3">{box(f, "start")}</td>
              <td className="py-1.5">{box(f, "end")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {error && <p className="mt-1 text-xs font-semibold text-danger">{error}</p>}
    </div>
  );
}
