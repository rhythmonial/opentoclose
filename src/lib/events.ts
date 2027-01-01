// Event dates are shown in Eastern time, the way Josie sets them.
export const eventWhen = (iso: string) =>
  `${new Date(iso).toLocaleString("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })} ET`;

// "2027-01-14T12:00" in Eastern time, for a datetime-local input.
export const easternLocalInput = (iso: string) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};

type CalendarEvent = { id: string; title: string; description: string; join_url: string; duration_minutes: number };

const icsStamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const endOf = (ev: CalendarEvent, startsAt: string) => new Date(new Date(startsAt).getTime() + ev.duration_minutes * 60_000);
const calendarDetails = (ev: CalendarEvent) =>
  [ev.description, ev.join_url && `Join: ${ev.join_url}`].filter(Boolean).join("\n\n");

// "Add to Google Calendar" for the chosen date.
export function googleCalendarUrl(ev: CalendarEvent, startsAt: string) {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: ev.title,
    dates: `${icsStamp(new Date(startsAt))}/${icsStamp(endOf(ev, startsAt))}`,
    details: calendarDetails(ev),
  });
  if (ev.join_url) q.set("location", ev.join_url);
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

// A calendar file (Apple Calendar, Outlook and the rest) for the chosen date.
export function eventIcs(ev: CalendarEvent, startsAt: string, pageUrl: string) {
  const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n/g, "\\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TC Optimize//Events//EN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${ev.id}@tcoptimize.com`,
    `DTSTAMP:${icsStamp(new Date())}`,
    `DTSTART:${icsStamp(new Date(startsAt))}`,
    `DTEND:${icsStamp(endOf(ev, startsAt))}`,
    `SUMMARY:${esc(ev.title)}`,
    `DESCRIPTION:${esc(calendarDetails(ev))}`,
    ev.join_url ? `LOCATION:${esc(ev.join_url)}` : "",
    `URL:${pageUrl}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");
}

// The tag registrants get (in Contacts), which the date campaign goes to.
export const eventTag = (title: string) => `Event: ${title}`;

// The "it's set" campaign for a chosen date: the date, the join link and
// add-to-calendar links. Filled in when a date is chosen; edited and sent
// from Campaigns.
export function eventDateCampaign(ev: CalendarEvent, startsAt: string, pageUrl: string) {
  const when = eventWhen(startsAt);
  return {
    name: `${ev.title}: date announcement`.slice(0, 200),
    subject: `${ev.title}: ${when}`,
    preview_text: `It's set! Save the date and add it to your calendar.`,
    body: [
      "Hi {{first_name|there}},",
      `Thanks for registering for **${ev.title}**. It's set for **${when}** (${ev.duration_minutes} minutes).`,
      ev.join_url ? `[button: Join the webinar](${ev.join_url})` : "",
      `Add it to your calendar so you don't miss it:`,
      `- [Add to Google Calendar](${googleCalendarUrl(ev, startsAt)})\n- [Add to Apple or Outlook calendar](${pageUrl}/calendar)`,
      "See you there!",
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

// An event's readable link name ("otc-goal-setting").
export const slugify = (v: string) =>
  v
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "") || "event";
export const isEventSlug = (v: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) && v.length <= 80;
export const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
