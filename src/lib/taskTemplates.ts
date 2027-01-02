// When a template task is due: a number of days before or after a date (the
// launch date, or an event's voting close or event date), or a number of days
// after another task in the template is done. Stored as an anchor, a signed
// number of days and, for a task, the item it follows.
export type Anchor = "launch" | "poll_close" | "event_date" | "task";
export const DATE_ANCHORS = [
  ["launch", "Launch date"],
  ["poll_close", "Voting closes"],
  ["event_date", "Event date"],
] as const;
const DATE_NAMES: Record<string, string> = { launch: "launch", poll_close: "voting closes", event_date: "the event" };
const UUID = /^[0-9a-f-]{36}$/i;

export function parseWhen(form: FormData, selfId?: string): { anchor: Anchor; day_offset: number; after_item_id: string | null } {
  const n = Math.max(0, Math.min(3650, Math.floor(Number(form.get("days")) || 0)));
  const after = String(form.get("after_item_id") ?? "");
  if (form.get("kind") === "task" && UUID.test(after) && after !== selfId) return { anchor: "task", day_offset: n, after_item_id: after };
  const a = String(form.get("date_anchor") ?? "launch");
  const anchor: Anchor = a === "poll_close" || a === "event_date" ? a : "launch";
  return { anchor, day_offset: form.get("dir") === "before" ? -n : n, after_item_id: null };
}

// The form's values for a stored item.
export function whenValue(anchor: string, offset: number, afterItemId: string | null) {
  return {
    days: Math.abs(offset),
    dir: offset < 0 ? "before" : "after",
    kind: anchor === "task" ? "task" : "date",
    dateAnchor: anchor === "task" ? "launch" : anchor,
    afterItemId: afterItemId ?? "",
  };
}

export function whenLabel(anchor: string, offset: number, afterTitle?: string) {
  const n = Math.abs(offset);
  const days = `${n} day${n === 1 ? "" : "s"}`;
  if (anchor === "task") return afterTitle ? (n === 0 ? `When "${afterTitle}" is done` : `${days} after "${afterTitle}" is done`) : `${days} after launch`;
  if (offset === 0) return anchor === "launch" ? "Launch day" : anchor === "poll_close" ? "Voting closes" : "Event day";
  return `${days} ${offset < 0 ? "before" : "after"} ${DATE_NAMES[anchor] ?? "launch"}`;
}

export const REPEATS: Record<string, string> = {
  weekly: "Repeat weekly (same weekday)",
  monthly: "Repeat monthly (same day)",
  quarterly: "Repeat quarterly (same day)",
  yearly: "Repeat yearly (same day)",
};
const MONTHS_STEP: Record<string, number> = { monthly: 1, quarterly: 3, yearly: 12 };

// The next launch of a repeating template after `ymd`: a week later, or the
// same day 1, 3 or 12 months on (that month's last day when it's shorter).
export function nextRepeatDate(ymd: string, recurrence: string, monthDay: number | null) {
  const d = new Date(`${ymd}T12:00:00Z`);
  if (recurrence === "weekly") {
    d.setUTCDate(d.getUTCDate() + 7);
    return d.toISOString().slice(0, 10);
  }
  const step = MONTHS_STEP[recurrence] ?? 1;
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + step; // 0-based month of the next launch
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(monthDay ?? d.getUTCDate(), last), 12)).toISOString().slice(0, 10);
}
