import type { ContractBlank } from "@/lib/contractBlanks";

// Comparing an uploaded contract with a saved library form, using the blanks
// found in each: the printed label, the page and where it sits.

const norm = (s: string | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const TOL = 0.03;

// Pairs each blank with the closest same-page blank in the other list that
// has the same label. Returns the pairs as [aIndex, bIndex].
function pair(a: ContractBlank[], b: ContractBlank[]): [number, number][] {
  const used = new Set<number>();
  const out: [number, number][] = [];
  a.forEach((x, i) => {
    let best = -1;
    let bestD = Infinity;
    b.forEach((y, j) => {
      if (used.has(j) || y.page !== x.page) return;
      if (norm(x.label) !== norm(y.label) || norm(x.after) !== norm(y.after)) return;
      const dx = Math.abs(x.x - y.x);
      const dy = Math.abs(x.y - y.y);
      if (dx > TOL || dy > TOL) return;
      if (dx + dy < bestD) {
        bestD = dx + dy;
        best = j;
      }
    });
    if (best >= 0) {
      used.add(best);
      out.push([i, best]);
    }
  });
  return out;
}

export type DocMatch = {
  kind: "same" | "close";
  // 0 to 1: the share of fields found in both.
  score: number;
  // Pages where a field is only on one side.
  changedPages: number[];
};

// "same": the identical file, or the same layout. "close": mostly the same
// fields, so likely another version. Anything else is a different form.
export function matchDocs(
  doc: { blanks: ContractBlank[]; page_count: number | null; file_hash?: string | null },
  lib: { blanks: ContractBlank[]; page_count: number | null; file_hash?: string | null },
): DocMatch | null {
  if (doc.file_hash && doc.file_hash === lib.file_hash) {
    return { kind: "same", score: 1, changedPages: [] };
  }
  const total = Math.max(doc.blanks.length, lib.blanks.length);
  if (total === 0) return null;
  const pairs = pair(doc.blanks, lib.blanks);
  const score = pairs.length / total;
  const samePages = doc.page_count === lib.page_count;
  const matchedA = new Set(pairs.map((p) => p[0]));
  const matchedB = new Set(pairs.map((p) => p[1]));
  const changed = new Set<number>();
  doc.blanks.forEach((x, i) => !matchedA.has(i) && changed.add(x.page));
  lib.blanks.forEach((x, i) => !matchedB.has(i) && changed.add(x.page));
  const changedPages = [...changed].sort((p, q) => p - q);
  if (samePages && score >= 0.95) return { kind: "same", score, changedPages };
  if (score >= 0.5) return { kind: "close", score, changedPages };
  return null;
}

const DECISIONS = [
  "fieldType",
  "choiceOptions",
  "choiceOf",
  "choiceName",
  "optionTitle",
  "optionTitles",
  "ifBlank",
  "removed",
  "tracked",
  "contactRole",
  "contactRoleName",
] as const;

// Carries the saved form's decisions (field types, choices, contact roles,
// what's tracked) onto the matching blanks of an uploaded version. Blanks
// with no match are left as found, to be answered in the builder.
export function carryDecisions(doc: ContractBlank[], lib: ContractBlank[]): ContractBlank[] {
  const pairs = pair(doc, lib);
  const out = doc.map((b) => ({ ...b }));
  for (const [i, j] of pairs) {
    for (const key of DECISIONS) {
      if (lib[j][key] !== undefined) (out[i] as Record<string, unknown>)[key] = lib[j][key];
    }
  }
  return out;
}

// What differs between an uploaded version and a saved form: fields only in
// the upload (new) and fields only in the saved form (gone), by page.
export function diffBlanks(doc: ContractBlank[], lib: ContractBlank[]) {
  const pairs = pair(doc, lib);
  const inDoc = new Set(pairs.map((p) => p[0]));
  const inLib = new Set(pairs.map((p) => p[1]));
  const name = (b: ContractBlank) => b.label.trim() || b.after.trim() || (b.type === "checkbox" ? "Checkbox" : "Blank");
  return {
    added: doc.flatMap((b, i) => (inDoc.has(i) ? [] : [{ page: b.page, name: name(b) }])),
    removed: lib.flatMap((b, i) => (inLib.has(i) ? [] : [{ page: b.page, name: name(b) }])),
  };
}
