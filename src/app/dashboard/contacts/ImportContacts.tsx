"use client";

import { useMemo, useState } from "react";
import { CONTACT_FILE_ACCEPT, readContactFile, type ContactTable } from "@/lib/contactFiles";
import { CONTACT_STAGES, isStage, type ContactStage } from "@/lib/contactStages";
import { listFrom } from "@/lib/contactConnections";
import { importContacts, type ImportRow } from "./email-actions";

const INPUT = "rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent";

type Field =
  | "email" | "first_name" | "last_name" | "full_name" | "company" | "phone"
  | "stage" | "tags" | "sources" | "states" | "tools" | "notes";
// "STP MemberPress" -> "stp-memberpress" (how tags are written).
const slug = (v: string) =>
  v
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9 _-]+/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 34);

const FIELDS: { key: Field; label: string; guess: RegExp }[] = [
  { key: "email", label: "Email", guess: /e-?mail/i },
  { key: "first_name", label: "First name", guess: /^first|first.?name|given/i },
  { key: "last_name", label: "Last name", guess: /^last|last.?name|surname|family/i },
  { key: "full_name", label: "Full name (if no first/last)", guess: /^(full.?)?name$|contact.?name/i },
  { key: "company", label: "Company / team", guess: /company|team|brokerage|organi[sz]ation|business/i },
  { key: "phone", label: "Phone", guess: /phone|mobile|cell/i },
  { key: "stage", label: "Stage (if the file has one)", guess: /^stage$/i },
  { key: "tags", label: "Tags (separated by commas)", guess: /^tags?$/i },
  { key: "sources", label: "Source (where you got them)", guess: /^sources?$/i },
  { key: "states", label: "State(s)", guess: /^states?|states? serviced/i },
  { key: "tools", label: "Tools used", guess: /tools?/i },
  { key: "notes", label: "Notes", guess: /notes?/i },
];

// A Stage cell ("Past client", "past_client", "Lead") as a stage, if it is one.
const stageFrom = (v: string) => {
  const k = v.trim().toLowerCase().replace(/[\s-]+/g, "_");
  const found = CONTACT_STAGES.find((st) => st.key === k || st.label.toLowerCase().replace(/\s+/g, "_") === k);
  return found && isStage(found.key) ? found.key : null;
};

// Import a list (CSV, Excel, vCard): match its columns, choose the stage
// (with an exception for rows whose column says something), tag everyone,
// confirm they're people Josie knows, then add them in chunks. Anyone
// already on the list keeps their details and subscription; missing
// details are filled in, tags added, and their stage only moves up.
export function ImportContacts({
  tagOptions,
  onClose,
  onDone,
}: {
  tagOptions: string[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [table, setTable] = useState<ContactTable | null>(null);
  const [fileName, setFileName] = useState("");
  const [map, setMap] = useState<Record<Field, number>>({} as Record<Field, number>);
  const [tags, setTags] = useState("");
  const [stage, setStage] = useState<ContactStage>("subscriber");
  // "Rows where [column] says [value] are [stage] instead."
  const [ruleCol, setRuleCol] = useState<number | null>(null);
  const [ruleValue, setRuleValue] = useState("");
  const [ruleStage, setRuleStage] = useState<ContactStage>("subscriber");
  // A column whose values become tags, one per word ("STPMemberPress
  // WordPress" -> stpmemberpress and wordpress).
  const [tagCol, setTagCol] = useState<number | null>(null);
  // Where everyone in this list came from ("SmartSuite"), added to each
  // row's own Source.
  const [listSource, setListSource] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<{ added: number; updated: number; skipped: number } | null>(null);

  async function choose(file: File) {
    setError(null);
    try {
      const t = await readContactFile(file, file.name);
      if (!t.columns.length || !t.rows.length) throw new Error("empty");
      setTable(t);
      setFileName(file.name);
      const guessed = {} as Record<Field, number>;
      for (const f of FIELDS) {
        const i = t.columns.findIndex((c) => f.guess.test(c.trim()));
        if (i >= 0 && !Object.values(guessed).includes(i)) guessed[f.key] = i;
      }
      setMap(guessed);
      // The list's own tag: import-<file name> ("Master Client List.csv" ->
      // import-master-client-list).
      if (!tags) setTags(slug(file.name.replace(/\.[^.]+$/, "")) || new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" }));
      // A source-like column (when it isn't the Source field) becomes tags.
      const src = t.columns.findIndex((c) => /origin|from|list/i.test(c));
      setTagCol(src >= 0 && !Object.values(guessed).includes(src) ? src : null);
    } catch {
      setError("Couldn't read that file. Try a CSV or Excel (.xlsx) file with a header row.");
    }
  }

  const rows: ImportRow[] = useMemo(() => {
    if (!table || map.email === undefined) return [];
    const cell = (r: string[], f: Field) => (map[f] === undefined ? "" : (r[map[f]] ?? "").trim());
    return table.rows
      .map((r) => {
        let first = cell(r, "first_name");
        let last = cell(r, "last_name");
        if (!first && !last && cell(r, "full_name")) {
          const parts = cell(r, "full_name").split(/\s+/);
          first = parts.shift() ?? "";
          last = parts.join(" ");
        }
        const ruled = ruleCol !== null && ruleValue.trim() && (r[ruleCol] ?? "").toLowerCase().includes(ruleValue.trim().toLowerCase());
        const fromTag =
          tagCol === null
            ? []
            : (r[tagCol] ?? "")
                .split(/[\s,;|/]+/)
                .map((v) => slug(v))
                .filter(Boolean);
        const ownStage = stageFrom(cell(r, "stage"));
        return {
          email: cell(r, "email"),
          first_name: first,
          last_name: last,
          company: cell(r, "company"),
          phone: cell(r, "phone"),
          stage: ruled ? ruleStage : (ownStage ?? stage),
          tags: [...fromTag, ...listFrom(cell(r, "tags")).map(slug)].filter(Boolean),
          sources: listFrom([listSource, cell(r, "sources")].join(",")),
          states: listFrom(cell(r, "states"), 60),
          tools: listFrom(cell(r, "tools")),
          notes: cell(r, "notes"),
        };
      })
      .filter((r) => r.email);
  }, [table, map, stage, ruleCol, ruleValue, ruleStage, tagCol, listSource]);
  const listName = slug(tags.replace(/^import-/i, "")).slice(0, 33);
  const listTag = listName ? `import-${listName}` : "";
  const valid = rows.filter((r) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email)).length;

  async function run() {
    const total = { added: 0, updated: 0, skipped: 0 };
    for (let i = 0; i < rows.length; i += 500) {
      setProgress(`Importing ${Math.min(i + 500, rows.length).toLocaleString()} of ${rows.length.toLocaleString()}…`);
      const res = await importContacts(rows.slice(i, i + 500), listTag ? [listTag] : []);
      if (!res.ok) {
        setProgress(null);
        setError(res.error ?? "Import stopped.");
        onDone();
        return;
      }
      total.added += res.added ?? 0;
      total.updated += res.updated ?? 0;
      total.skipped += res.skipped ?? 0;
    }
    setProgress(null);
    setResult(total);
    onDone();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/40 p-4" onClick={onClose}>
      <div className="mt-10 w-full max-w-2xl rounded-xl bg-surface p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-display text-lg font-bold text-navy">Import contacts</h2>

        {result ? (
          <div className="mt-4 flex flex-col gap-3 text-sm text-ink">
            <p>
              <span className="font-semibold">{result.added.toLocaleString()}</span> added,{" "}
              <span className="font-semibold">{result.updated.toLocaleString()}</span> already on your list (tags added),{" "}
              <span className="font-semibold">{result.skipped.toLocaleString()}</span> skipped (not a valid email).
            </p>
            <button type="button" onClick={onClose} className="self-end rounded-lg bg-accent px-4 py-2 font-semibold text-white">
              Done
            </button>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-ink-soft">File (CSV, Excel or vCard, with a header row)</span>
              <input
                type="file"
                accept={CONTACT_FILE_ACCEPT}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void choose(f);
                }}
                className="text-sm"
              />
            </label>

            {table && (
              <>
                <div>
                  <p className="text-xs font-semibold text-ink-soft">
                    Match the columns in {fileName} ({table.rows.length.toLocaleString()} rows)
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {FIELDS.map((f) => (
                      <label key={f.key} className="flex items-center justify-between gap-2 text-sm">
                        <span className="text-ink">{f.label}</span>
                        <select
                          value={map[f.key] ?? ""}
                          onChange={(e) =>
                            setMap((m) => {
                              const next = { ...m };
                              if (e.target.value === "") delete next[f.key];
                              else next[f.key] = Number(e.target.value);
                              return next;
                            })
                          }
                          className={`${INPUT} w-48 py-1.5`}
                        >
                          <option value="">—</option>
                          {table.columns.map((c, i) => (
                            <option key={i} value={i}>
                              {c || `Column ${i + 1}`}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-2 rounded-lg border border-border bg-bg px-3 py-3">
                  <label className="flex flex-wrap items-center gap-2 text-sm text-ink">
                    {map.stage !== undefined ? "Rows without a stage are" : "Everyone in this list is a"}
                    <select value={stage} onChange={(e) => setStage(e.target.value as ContactStage)} className={`${INPUT} py-1.5`}>
                      {CONTACT_STAGES.map((st) => (
                        <option key={st.key} value={st.key}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex flex-wrap items-center gap-2 text-sm text-ink">
                    except rows where
                    <select
                      value={ruleCol ?? ""}
                      onChange={(e) => setRuleCol(e.target.value === "" ? null : Number(e.target.value))}
                      className={`${INPUT} py-1.5`}
                    >
                      <option value="">(no exception)</option>
                      {table.columns.map((c, i) => (
                        <option key={i} value={i}>
                          {c || `Column ${i + 1}`}
                        </option>
                      ))}
                    </select>
                    {ruleCol !== null && (
                      <>
                        says
                        <input value={ruleValue} onChange={(e) => setRuleValue(e.target.value)} placeholder="e.g. Pipedrive" className={`${INPUT} w-36 py-1.5`} />
                        , who are
                        <select value={ruleStage} onChange={(e) => setRuleStage(e.target.value as ContactStage)} className={`${INPUT} py-1.5`}>
                          {CONTACT_STAGES.map((st) => (
                            <option key={st.key} value={st.key}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </>
                    )}
                  </div>
                  <label className="flex flex-wrap items-center gap-2 text-sm text-ink">
                    Tag each row with where it came from, using
                    <select
                      value={tagCol ?? ""}
                      onChange={(e) => setTagCol(e.target.value === "" ? null : Number(e.target.value))}
                      className={`${INPUT} py-1.5`}
                    >
                      <option value="">(no column)</option>
                      {table.columns.map((c, i) => (
                        <option key={i} value={i}>
                          {c || `Column ${i + 1}`}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs text-ink-faint">
                      (each word becomes its own tag: &ldquo;STPMemberPress WordPress&rdquo; &rarr; stpmemberpress and wordpress)
                    </span>
                  </label>
                  {map.email !== undefined && (
                    <p className="text-xs text-ink-soft">
                      {CONTACT_STAGES.map((st) => {
                        const n = rows.filter((r) => r.stage === st.key).length;
                        return n ? `${n.toLocaleString()} ${n === 1 ? st.label.toLowerCase() : st.plural.toLowerCase()}` : null;
                      })
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </div>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-ink-soft">Where everyone in this list came from (Source)</span>
                  <input
                    value={listSource}
                    onChange={(e) => setListSource(e.target.value)}
                    placeholder="e.g. SmartSuite"
                    className={INPUT}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-ink-soft">Name this list (everyone in it gets this tag)</span>
                  <div className="flex items-center rounded-lg border border-border bg-bg focus-within:border-accent">
                    <span className="pl-3 text-sm text-ink-faint">import-</span>
                    <input
                      value={tags}
                      onChange={(e) => setTags(e.target.value)}
                      list="import-tags"
                      className="w-full bg-transparent px-1 py-2 text-sm text-ink outline-none"
                    />
                  </div>
                  <datalist id="import-tags">
                    {tagOptions
                      .filter((t) => t.startsWith("import-"))
                      .map((t) => (
                        <option key={t} value={t.slice(7)} />
                      ))}
                  </datalist>
                  <span className="text-xs text-ink-faint">
                    Tag: <span className="font-mono">{listTag || "import-…"}</span>. Use it to pick this list for a campaign.
                  </span>
                </label>

                <p className="text-sm text-ink">
                  {map.email === undefined ? (
                    <span className="text-danger">Choose which column has the email.</span>
                  ) : (
                    <>
                      <span className="font-semibold">{valid.toLocaleString()}</span> valid email{valid === 1 ? "" : "s"} found
                      {rows.length - valid > 0 && <span className="text-ink-faint"> ({(rows.length - valid).toLocaleString()} invalid will be skipped)</span>}.
                    </>
                  )}
                </p>

                <label className="flex items-start gap-2 rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    These are people I know or who asked to hear from me (clients, past clients, people I&rsquo;ve trained or who joined my group),
                    not a purchased or scraped list.
                  </span>
                </label>
              </>
            )}

            {error && <p className="text-sm text-danger">{error}</p>}
            {progress && <p className="text-sm text-ink-soft">{progress}</p>}

            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-semibold text-ink-soft">
                Cancel
              </button>
              <button
                type="button"
                disabled={!table || !valid || !consent || Boolean(progress)}
                onClick={run}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                Import {valid ? valid.toLocaleString() : ""}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
