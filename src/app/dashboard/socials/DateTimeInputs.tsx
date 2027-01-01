"use client";

import { useState } from "react";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const pad = (n: number) => String(n).padStart(2, "0");
const ymdOf = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const easternToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const dayLabel = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
const timeLabel = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "AM" : "PM"}`;
};
const slotLabel = (v: string) => `${dayLabel(v.slice(0, 10))} · ${timeLabel(v.slice(11, 16))}`;

// A month calendar for picking dates and times (Eastern time). With
// `multiple`, each picked day can get one or more times, sent as `name`
// ("YYYY-MM-DDTHH:MM") once per time; otherwise one date and time, or none.
// `marked` days (e.g. dates already offered) are outlined.
export function DateTimeInputs({
  inputClass,
  name = "starts_at",
  multiple = true,
  defaultValue,
  marked = [],
  defaultTime = "12:00",
}: {
  inputClass: string;
  name?: string;
  multiple?: boolean;
  defaultValue?: string;
  marked?: string[];
  defaultTime?: string;
}) {
  const [today] = useState(easternToday);
  const start = (defaultValue || today).slice(0, 7);
  const [month, setMonth] = useState({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) - 1 });
  const [picked, setPicked] = useState<string[]>(defaultValue ? [defaultValue.slice(0, 16)] : []);
  const [activeDay, setActiveDay] = useState<string | null>(defaultValue ? defaultValue.slice(0, 10) : null);
  const [time, setTime] = useState(defaultValue ? defaultValue.slice(11, 16) : defaultTime);

  const first = new Date(Date.UTC(month.y, month.m, 1)).getUTCDay();
  const days = new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const monthName = new Date(Date.UTC(month.y, month.m, 1)).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
  const markedDays = new Set(marked.map((v) => v.slice(0, 10)));
  const countOn = (ymd: string) => picked.filter((v) => v.startsWith(ymd)).length;
  const move = (delta: number) =>
    setMonth(({ y, m }) => ({ y: y + Math.floor((m + delta) / 12), m: (((m + delta) % 12) + 12) % 12 }));

  const add = (day: string, hm: string) => {
    if (!/^\d{2}:\d{2}$/.test(hm)) return;
    const v = `${day}T${hm}`;
    setPicked((p) => (multiple ? [...new Set([...p, v])].sort() : [v]));
  };
  const clickDay = (ymd: string) => {
    setActiveDay(ymd);
    if (!multiple) add(ymd, time);
  };

  return (
    <div className="flex flex-col gap-2 font-normal">
      {picked.map((v) => (
        <input key={v} type="hidden" name={name} value={v} />
      ))}
      {!multiple && picked.length === 0 && <input type="hidden" name={name} value="" />}

      <div className="w-full max-w-xs rounded-lg border border-border bg-bg p-2">
        <div className="mb-1 flex items-center justify-between">
          <button type="button" onClick={() => move(-1)} className="rounded px-2 py-0.5 text-ink-soft hover:bg-surface" aria-label="Previous month">
            ‹
          </button>
          <span className="text-xs font-bold text-ink">{monthName}</span>
          <button type="button" onClick={() => move(1)} className="rounded px-2 py-0.5 text-ink-soft hover:bg-surface" aria-label="Next month">
            ›
          </button>
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-center">
          {WEEKDAYS.map((w) => (
            <span key={w} className="py-0.5 text-[10px] font-semibold text-ink-faint">
              {w}
            </span>
          ))}
          {cells.map((d, i) => {
            if (d === null) return <span key={`b${i}`} />;
            const ymd = ymdOf(month.y, month.m, d);
            const n = countOn(ymd);
            const past = ymd < today;
            return (
              <button
                key={ymd}
                type="button"
                disabled={past}
                onClick={() => clickDay(ymd)}
                title={n ? `${n} time${n === 1 ? "" : "s"} picked` : markedDays.has(ymd) ? "Already offered" : undefined}
                className={`relative rounded py-1 text-xs ${
                  n
                    ? "bg-accent font-bold text-white"
                    : activeDay === ymd
                      ? "bg-accent/15 font-semibold text-accent"
                      : past
                        ? "text-ink-faint/50"
                        : "text-ink hover:bg-surface"
                } ${markedDays.has(ymd) && !n ? "ring-1 ring-accent" : ""} ${ymd === today && !n ? "underline" : ""}`}
              >
                {d}
                {n > 1 && <span className="absolute right-0.5 top-0 text-[8px]">{n}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {activeDay && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
          <span className="font-semibold text-ink">{dayLabel(activeDay)}</span>
          <input
            type="time"
            value={time}
            onChange={(e) => {
              setTime(e.target.value);
              if (!multiple) add(activeDay, e.target.value);
            }}
            className={`${inputClass} w-32`}
            aria-label="Time (ET)"
          />
          <span>ET</span>
          {multiple && (
            <button
              type="button"
              onClick={() => add(activeDay, time)}
              className="rounded-md border border-accent px-2.5 py-1 font-semibold text-accent hover:bg-accent hover:text-white"
            >
              Add this time
            </button>
          )}
        </div>
      )}
      {multiple && !activeDay && <p className="text-xs text-ink-faint">Click a day, then add one or more times.</p>}

      {picked.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {picked.map((v) => (
            <li key={v} className="flex items-center gap-1 rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-semibold text-accent">
              {slotLabel(v)}
              <button
                type="button"
                onClick={() => setPicked((p) => p.filter((x) => x !== v))}
                className="text-accent/70 hover:text-danger"
                aria-label={`Remove ${slotLabel(v)}`}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
