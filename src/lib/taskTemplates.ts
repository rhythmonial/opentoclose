// When a template task is due: days after the launch date, or days before or
// after an event's voting close or event date. Stored as an anchor and a
// signed number of days.
export const WHEN_OPTIONS = [
  ["launch", "days after launch"],
  ["poll_before", "days before voting closes"],
  ["poll_after", "days after voting closes"],
  ["event_before", "days before the event"],
  ["event_after", "days after the event"],
] as const;

export type Anchor = "launch" | "poll_close" | "event_date";

export function parseWhen(days: FormDataEntryValue | null, when: FormDataEntryValue | null): { anchor: Anchor; day_offset: number } {
  const n = Math.max(0, Math.min(3650, Math.floor(Number(days) || 0)));
  const w = String(when ?? "launch");
  if (w === "poll_before") return { anchor: "poll_close", day_offset: -n };
  if (w === "poll_after") return { anchor: "poll_close", day_offset: n };
  if (w === "event_before") return { anchor: "event_date", day_offset: -n };
  if (w === "event_after") return { anchor: "event_date", day_offset: n };
  return { anchor: "launch", day_offset: n };
}

// The form's values for a stored item.
export function whenValue(anchor: string, offset: number) {
  const base = anchor === "poll_close" ? "poll" : anchor === "event_date" ? "event" : null;
  return { days: Math.abs(offset), when: base ? `${base}_${offset < 0 ? "before" : "after"}` : "launch" };
}

export function whenLabel(anchor: string, offset: number) {
  if (anchor === "launch") return `Day ${offset}`;
  const what = anchor === "poll_close" ? "voting closes" : "the event";
  if (offset === 0) return anchor === "poll_close" ? "Voting closes" : "Event day";
  const n = Math.abs(offset);
  return `${n} day${n === 1 ? "" : "s"} ${offset < 0 ? "before" : "after"} ${what}`;
}
