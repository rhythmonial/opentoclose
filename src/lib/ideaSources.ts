import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/lib/supabase/types";

// Resources > Sources: pages to get content ideas from. A watched source is
// read once a day; each entry on it that hasn't been seen before becomes a
// Production idea.

type Db = SupabaseClient<Database>;
type Source = Tables<"idea_sources">;

export type SourceEntry = {
  key: string;
  title: string;
  link: string | null;
  summary: string | null;
  date: string | null; // YYYY-MM-DD
};

// At most this many new ideas from one source in one check, so a page that
// changes its layout can't flood Production.
const MAX_NEW = 15;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function plain(html: string) {
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, " ")
    .trim();
}

const tag = (html: string, name: string) =>
  html.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? null;

function ymd(raw: string | null) {
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

// An RSS or Atom feed: one entry per <item> or <entry>.
function feedEntries(xml: string): SourceEntry[] {
  const blocks = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) ?? [];
  return blocks.flatMap((b) => {
    const title = plain(tag(b, "title") ?? "");
    const link =
      plain(tag(b, "link") ?? "") || b.match(/<link\b[^>]*href="([^"]+)"/i)?.[1] || null;
    const key = plain(tag(b, "guid") ?? tag(b, "id") ?? "") || link || title;
    if (!title || !key) return [];
    const summary =
      plain(tag(b, "description") ?? tag(b, "summary") ?? tag(b, "media:description") ?? tag(b, "content") ?? "") ||
      null;
    const date = ymd(plain(tag(b, "pubDate") ?? tag(b, "published") ?? tag(b, "updated") ?? "") || null);
    return [{ key, title, link, summary, date }];
  });
}

// A web page that lists its entries as <article id="..."> blocks (like the
// OpenToClose bug fixes page): the heading is the title, the first paragraph
// the summary, and the nearest date before it the date.
function pageEntries(html: string, pageUrl: string): SourceEntry[] {
  const out: SourceEntry[] = [];
  const re = /<article\b([^>]*)>([\s\S]*?)<\/article>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    const id = m[1].match(/\bid="([^"]+)"/i)?.[1];
    const body = m[2];
    const title = plain(body.match(/<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>/i)?.[1] ?? "");
    if (!id || !title) continue;
    const href = body.match(/<h[1-4]\b[^>]*>[\s\S]*?<a\b[^>]*href="([^"]+)"/i)?.[1];
    let link: string;
    try {
      link = new URL(href ?? `#${id}`, pageUrl).toString();
    } catch {
      link = pageUrl;
    }
    const before = html.slice(0, m.index + body.length);
    const dates = [...before.matchAll(/<time\b[^>]*datetime="([^"]+)"/gi)];
    out.push({
      key: id,
      title,
      link,
      summary: plain(tag(body, "p") ?? "") || null,
      date: ymd(dates.at(-1)?.[1] ?? null),
    });
  }
  return out;
}

// Facebook pages and groups need a login, so they can't be read; posts from
// them come in through Quick add instead.
export const isFacebook = (url: string) => {
  try {
    return /(^|\.)(facebook|fb)\.com$/i.test(new URL(url).hostname);
  } catch {
    return false;
  }
};

async function fetchText(url: string) {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; OTCSetupIdeas/1.0)", Accept: "text/html,application/xml;q=0.9,*/*;q=0.8" },
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`The page answered ${res.status}.`);
  return res.text();
}

const isFeed = (text: string) => /<(rss|feed)\b/i.test(text.slice(0, 2000));

export async function readSource(url: string): Promise<SourceEntry[]> {
  if (isFacebook(url)) throw new Error("Facebook can't be read without a login. Use Quick add for its posts.");
  const text = await fetchText(url);
  let entries = isFeed(text) ? feedEntries(text) : pageEntries(text, url);
  // Pages that build their list in the browser (like a YouTube channel)
  // often point to a feed of the same list; read that instead.
  if (entries.length === 0 && !isFeed(text)) {
    const feed = text.match(/<link\b[^>]*type="application\/(?:rss|atom)\+xml"[^>]*>/i)?.[0].match(/href="([^"]+)"/i)?.[1];
    if (feed) {
      const feedUrl = new URL(feed.replace(/&amp;/g, "&"), url).toString();
      const feedText = await fetchText(feedUrl);
      if (isFeed(feedText)) entries = feedEntries(feedText);
    }
  }
  if (entries.length === 0) throw new Error("Couldn't find any entries on this page.");
  return entries;
}

const ideaNotes = (source: Source, e: SourceEntry) =>
  [e.summary, `From ${source.name}${e.date ? ` (${e.date})` : ""}: ${e.link ?? source.url}`].filter(Boolean).join("\n\n");

// Adds one entry to Production as an idea and records it.
export async function addEntryAsIdea(db: Db, source: Source, e: SourceEntry, isNew = false) {
  const { data: video, error } = await db
    .from("social_videos")
    .insert({ title: e.title, status: "idea", notes: ideaNotes(source, e) })
    .select("id")
    .single();
  if (error || !video) return null;
  await db.from("idea_source_entries").upsert({
    source_id: source.id,
    entry_key: e.key,
    title: e.title,
    link: e.link,
    summary: e.summary,
    entry_date: e.date,
    video_id: video.id,
    is_new: isNew,
  });
  return video.id;
}

// Reads a source and records what's on it. The first check only records
// what's already there; later checks add each new entry as an idea (or, for
// a source that isn't watched, just list it) and mark it new for the menu
// bubble. Deleted entries stay recorded, so they're never added again.
export async function checkSource(db: Db, source: Source) {
  let entries: SourceEntry[];
  try {
    entries = await readSource(source.url);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Couldn't read the page.";
    await db
      .from("idea_sources")
      .update({ last_checked_at: new Date().toISOString(), last_error: message })
      .eq("id", source.id);
    return { added: 0, error: message };
  }

  const { data: seen } = await db.from("idea_source_entries").select("entry_key").eq("source_id", source.id);
  const seenKeys = new Set((seen ?? []).map((s) => s.entry_key));
  const fresh = entries.filter((e) => !seenKeys.has(e.key));
  // Nothing recorded yet (even if an earlier read failed): this is the first
  // check, which only lists what's there.
  const firstCheck = seenKeys.size === 0;

  let added = 0;
  if (firstCheck || !source.watch) {
    if (fresh.length) {
      await db.from("idea_source_entries").upsert(
        fresh.map((e) => ({
          source_id: source.id,
          entry_key: e.key,
          title: e.title,
          link: e.link,
          summary: e.summary,
          entry_date: e.date,
          is_new: !firstCheck,
        })),
      );
    }
  } else {
    for (const e of fresh.slice(0, MAX_NEW)) {
      if (await addEntryAsIdea(db, source, e, true)) added++;
    }
  }
  await db
    .from("idea_sources")
    .update({ last_checked_at: new Date().toISOString(), last_error: null })
    .eq("id", source.id);
  return { added, error: null };
}
