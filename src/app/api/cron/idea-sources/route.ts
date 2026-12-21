import { createAdminClient } from "@/lib/supabase/admin";
import { checkSource } from "@/lib/ideaSources";

// Run daily by Vercel (vercel.json): checks every watched idea source and
// adds its new entries to Production as ideas. With CRON_SECRET set, only
// Vercel's own call is accepted; either way a source is checked at most once
// every few hours.
const MIN_HOURS = 6;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const db = createAdminClient();
  const { data: sources } = await db.from("idea_sources").select("*").eq("watch", true);
  const cutoff = Date.now() - MIN_HOURS * 60 * 60 * 1000;
  const results = [];
  for (const source of sources ?? []) {
    if (source.last_checked_at && new Date(source.last_checked_at).getTime() > cutoff) continue;
    const r = await checkSource(db, source);
    results.push({ name: source.name, ...r });
  }
  return Response.json({ checked: results.length, results });
}
