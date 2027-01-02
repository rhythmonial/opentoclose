// The Facebook group's size over time, from the total member counts logged
// in Social Media > Facebook Group.
type Day = { log_date: string; members: number | null; new_members: number };

const addDays = (ymd: string, days: number) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export function groupGrowth(log: Day[], today: string) {
  const counted = log.filter((l) => l.members !== null).sort((a, b) => a.log_date.localeCompare(b.log_date));
  // The count on a day: the last one logged on or before it.
  const membersOn = (ymd: string) => {
    let n: number | null = null;
    for (const l of counted) {
      if (l.log_date > ymd) break;
      n = l.members;
    }
    return n;
  };
  // New members on a logged day: the change since the count before it (the
  // number typed in, for days from before counts were logged).
  const newOn = (l: Day) => {
    if (l.members === null) return l.new_members;
    const before = membersOn(addDays(l.log_date, -1));
    return before === null ? null : l.members - before;
  };
  const latest = counted.at(-1) ?? null;
  // Growth over the last N days, and over the N days before that.
  const period = (days: number) => {
    const now = membersOn(today);
    const start = membersOn(addDays(today, -days));
    const prevStart = membersOn(addDays(today, -2 * days));
    return {
      days,
      gain: now !== null && start !== null ? now - start : null,
      start,
      prevGain: start !== null && prevStart !== null ? start - prevStart : null,
    };
  };
  const newSince = (from: string) =>
    log.filter((l) => l.log_date >= from).reduce((sum, l) => sum + Math.max(0, newOn(l) ?? 0), 0);
  return { latest, membersOn, newOn, period, newSince };
}
