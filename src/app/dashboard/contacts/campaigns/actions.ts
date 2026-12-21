"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { oneClickUrl, renderCampaign, unsubscribeUrl, CAMPAIGN_FROM_EMAIL } from "@/lib/campaignRender";
import { sendSesEmail } from "@/lib/ses";
import { isStage } from "@/lib/contactStages";

type Result = { ok: boolean; error?: string };
const UUID = /^[0-9a-f-]{36}$/i;
const BATCH = 50;
// Sent a few at a time with a pause between, under Amazon's per-second
// sending limit.
const AT_ONCE = 5;
const PAUSE_MS = 1100;
const throttled = (error: string) => /rate exceeded|throttl|too many requests/i.test(error);

async function staff() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return supabase;
}
type Db = Awaited<ReturnType<typeof staff>>;

export async function createCampaign() {
  const supabase = await staff();
  const { data, error } = await supabase
    .from("email_campaigns")
    .insert({ name: `New campaign ${new Date().toLocaleDateString("en-US", { timeZone: "America/New_York" })}` })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Couldn't create the campaign.");
  redirect(`/dashboard/contacts/campaigns/${data.id}`);
}

export async function duplicateCampaign(id: string) {
  if (!UUID.test(id)) return;
  const supabase = await staff();
  const { data: c } = await supabase.from("email_campaigns").select("*").eq("id", id).maybeSingle();
  if (!c) return;
  const { data } = await supabase
    .from("email_campaigns")
    .insert({ name: `${c.name} (copy)`, subject: c.subject, preview_text: c.preview_text, format: c.format, body: c.body, tags: c.tags, exclude_tags: c.exclude_tags, stages: c.stages })
    .select("id")
    .single();
  if (data) redirect(`/dashboard/contacts/campaigns/${data.id}`);
}

export type CampaignDraft = {
  name: string;
  subject: string;
  preview_text: string;
  format: "markdown" | "html";
  body: string;
  tags: string[];
  exclude_tags: string[];
  stages: string[];
};

export async function saveCampaign(id: string, d: CampaignDraft): Promise<Result> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown campaign." };
  const supabase = await staff();
  const { error } = await supabase
    .from("email_campaigns")
    .update({
      name: d.name.trim().slice(0, 200) || "Untitled campaign",
      subject: d.subject.slice(0, 300),
      preview_text: d.preview_text.slice(0, 300),
      format: d.format === "html" ? "html" : "markdown",
      body: d.body.slice(0, 500000),
      tags: d.tags.slice(0, 30),
      exclude_tags: d.exclude_tags.slice(0, 30),
      stages: d.stages.filter(isStage),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .in("status", ["draft", "scheduled"]);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// Everyone who'd get it: subscribed, not bounced or marked as spam, in any
// of the stages (every stage but Archived if none picked) and with any of
// the tags, sources ("source:SmartSuite") or imports ("import:gmail-112026")
// (any stage but Archived if only tags are picked), and none of the excluded
// ones. Nothing picked at all means no one: a campaign never goes to
// everyone by default.
const list = (v: string[]) => `{${v.map((t) => `"${t.replace(/["\\{}]/g, "")}"`).join(",")}}`;
function split(chosen: string[]) {
  const out = { tags: [] as string[], sources: [] as string[], imports: [] as string[] };
  for (const c of chosen) {
    if (c.startsWith("source:")) out.sources.push(c.slice(7));
    else if (c.startsWith("import:")) out.imports.push(c.slice(7));
    else out.tags.push(c);
  }
  return out;
}

export type Audience = { total: number; byStage: Record<string, number> };
const audienceChosen = (tags: string[], stages: string[]) => tags.length > 0 || stages.filter(isStage).length > 0;

async function recipients(supabase: Db, tags: string[], exclude: string[], stages: string[] = []) {
  if (!audienceChosen(tags, stages)) return [];
  const want = split(tags);
  const skip = split(exclude);
  const any = (["tags", "sources", "imports"] as const)
    .filter((k) => want[k].length)
    .map((k) => `${k}.ov.${list(want[k])}`);
  const out: { id: string; email: string; stage: string }[] = [];
  for (let from = 0; ; from += 1000) {
    let q = supabase
      .from("email_contacts")
      .select("id, email, stage")
      .is("unsubscribed_at", null)
      .is("bounced_at", null)
      .is("complained_at", null);
    if (any.length) q = q.or(any.join(","));
    q = stages.length ? q.in("stage", stages.filter(isStage)) : q.neq("stage", "archived");
    for (const k of ["tags", "sources", "imports"] as const) {
      if (skip[k].length) q = q.not(k, "ov", list(skip[k]));
    }
    const { data } = await q.order("created_at").range(from, from + 999);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

// How many it would go to, and how many in each stage.
export async function countRecipients(tags: string[], exclude: string[], stages: string[] = []): Promise<Audience> {
  const list = await recipients(await staff(), tags, exclude, stages);
  const byStage: Record<string, number> = {};
  for (const r of list) byStage[r.stage] = (byStage[r.stage] ?? 0) + 1;
  return { total: list.length, byStage };
}

async function sendOne(
  campaign: { id: string; subject: string; preview_text: string; format: string; body: string },
  contact: { email: string; first_name: string | null; last_name: string | null; company: string | null; unsubscribe_token: string },
  test = false,
) {
  const msg = renderCampaign(campaign, contact, unsubscribeUrl(contact.unsubscribe_token));
  return sendSesEmail({
    to: contact.email,
    subject: test ? `[Test] ${msg.subject}` : msg.subject,
    html: msg.html,
    text: msg.text,
    headers: {
      "List-Unsubscribe": `<${oneClickUrl(contact.unsubscribe_token)}>, <mailto:${CAMPAIGN_FROM_EMAIL}?subject=unsubscribe>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    tags: { campaign: campaign.id },
  });
}

// A test to one address (merge fields from that lead if they're on the
// list, otherwise blank).
export async function sendTest(id: string, to: string): Promise<Result> {
  const email = to.trim().toLowerCase();
  if (!UUID.test(id) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Enter a valid email." };
  const supabase = await staff();
  const { data: c } = await supabase.from("email_campaigns").select("*").eq("id", id).maybeSingle();
  if (!c) return { ok: false, error: "Unknown campaign." };
  const { data: lead } = await supabase
    .from("email_contacts")
    .select("email, first_name, last_name, company, unsubscribe_token")
    .ilike("email", email)
    .maybeSingle();
  const res = await sendOne(
    c,
    lead ?? { email, first_name: null, last_name: null, company: null, unsubscribe_token: "00000000-0000-0000-0000-000000000000" },
    true,
  );
  return res.ok ? { ok: true } : { ok: false, error: res.error };
}

// Queues an email for everyone it goes to, then the page sends them in
// batches (sendBatch).
export async function startCampaign(id: string): Promise<Result & { total?: number }> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown campaign." };
  const supabase = await staff();
  const { data: c } = await supabase.from("email_campaigns").select("*").eq("id", id).maybeSingle();
  if (!c) return { ok: false, error: "Unknown campaign." };
  if (c.status !== "draft" && c.status !== "scheduled") return { ok: false, error: "This campaign has already been sent." };
  if (!c.subject.trim() || !c.body.trim()) return { ok: false, error: "Add a subject and a message first." };
  if (!audienceChosen(c.tags, c.stages)) return { ok: false, error: "Pick at least one stage or tag for who gets this." };
  const list = await recipients(supabase, c.tags, c.exclude_tags, c.stages);
  if (list.length === 0) return { ok: false, error: "No one matches these stages and tags." };
  for (let i = 0; i < list.length; i += 500) {
    const { error } = await supabase
      .from("email_sends")
      .upsert(
        list.slice(i, i + 500).map((r) => ({ campaign_id: id, contact_id: r.id, email: r.email })),
        { onConflict: "campaign_id,contact_id", ignoreDuplicates: true },
      );
    if (error) return { ok: false, error: error.message };
  }
  await supabase.from("email_campaigns").update({ status: "sending", started_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/dashboard/contacts/campaigns");
  return { ok: true, total: list.length };
}

// Sends the next batch. Returns how many are left (0 when it's done).
export async function sendBatch(id: string): Promise<Result & { left?: number; sent?: number; failed?: number }> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown campaign." };
  const supabase = await staff();
  const { data: c } = await supabase.from("email_campaigns").select("*").eq("id", id).maybeSingle();
  if (!c) return { ok: false, error: "Unknown campaign." };
  if (c.status !== "sending") return { ok: true, left: 0 };
  const { data: queued } = await supabase
    .from("email_sends")
    .select("id, contact_id, email_contacts(email, first_name, last_name, company, unsubscribe_token, unsubscribed_at, bounced_at, complained_at)")
    .eq("campaign_id", id)
    .eq("status", "queued")
    .limit(BATCH);
  let sent = 0;
  let failed = 0;
  const rows = queued ?? [];
  for (let i = 0; i < rows.length; i += AT_ONCE) {
    if (i > 0) await new Promise((r) => setTimeout(r, PAUSE_MS));
    await Promise.all(
      rows.slice(i, i + AT_ONCE).map(async (row) => {
        const contact = row.email_contacts;
        // Unsubscribed (or bounced) since it was queued: skip them.
        if (!contact || contact.unsubscribed_at || contact.bounced_at || contact.complained_at) {
          await supabase.from("email_sends").update({ status: "skipped" }).eq("id", row.id);
          return;
        }
        const res = await sendOne(c, contact);
        if (res.ok) {
          sent++;
          await supabase
            .from("email_sends")
            .update({ status: "sent", message_id: res.messageId, sent_at: new Date().toISOString() })
            .eq("id", row.id);
        } else if (!throttled(res.error)) {
          failed++;
          await supabase.from("email_sends").update({ status: "failed", error: res.error }).eq("id", row.id);
        }
        // Amazon said slow down: it stays queued for the next batch.
      }),
    );
  }
  // Stop on the first batch where nothing could send (keys missing,
  // account paused), leaving the rest queued to resume.
  if (rows.length > 0 && sent === 0 && failed > 0) {
    const { data: last } = await supabase.from("email_sends").select("error").eq("campaign_id", id).eq("status", "failed").limit(1).maybeSingle();
    await supabase.from("email_sends").update({ status: "queued", error: null }).eq("campaign_id", id).eq("status", "failed");
    return { ok: false, error: last?.error ?? "Couldn't send." };
  }
  const { count } = await supabase
    .from("email_sends")
    .select("id", { count: "exact", head: true })
    .eq("campaign_id", id)
    .eq("status", "queued");
  if (!count) {
    await supabase.from("email_campaigns").update({ status: "sent", finished_at: new Date().toISOString() }).eq("id", id);
    revalidatePath("/dashboard/contacts/campaigns");
  }
  return { ok: true, left: count ?? 0, sent, failed };
}

// Stops a send part-way: the rest aren't sent.
export async function cancelCampaign(id: string): Promise<Result> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown campaign." };
  const supabase = await staff();
  await supabase.from("email_sends").update({ status: "skipped" }).eq("campaign_id", id).eq("status", "queued");
  await supabase.from("email_campaigns").update({ status: "canceled", finished_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/dashboard/contacts/campaigns");
  return { ok: true };
}

export async function deleteCampaign(id: string) {
  if (!UUID.test(id)) return;
  const supabase = await staff();
  await supabase.from("email_campaigns").delete().eq("id", id).in("status", ["draft", "scheduled", "canceled"]);
  redirect("/dashboard/contacts/campaigns");
}

// A new draft campaign for everyone who opened this one: they're tagged
// "opened-<campaign name>", and the draft goes to that tag.
export async function createCampaignForOpeners(formData: FormData) {
  const id = String(formData.get("campaign_id") ?? "");
  if (!UUID.test(id)) return;
  const supabase = await staff();
  const { data: c } = await supabase.from("email_campaigns").select("name").eq("id", id).maybeSingle();
  if (!c) return;

  const contactIds: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase
      .from("email_sends")
      .select("contact_id")
      .eq("campaign_id", id)
      .not("opened_at", "is", null)
      .not("contact_id", "is", null)
      .order("created_at")
      .range(from, from + 999);
    contactIds.push(...(data ?? []).map((r) => r.contact_id as string));
    if (!data || data.length < 1000) break;
  }
  if (contactIds.length === 0) return;

  const slug = c.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const tag = `opened-${slug || "campaign"}`;
  for (let i = 0; i < contactIds.length; i += 150) {
    const { error } = await supabase.rpc("email_contacts_tag", { ids: contactIds.slice(i, i + 150), tag, add: true });
    if (error) throw new Error(error.message);
  }

  const { data } = await supabase
    .from("email_campaigns")
    .insert({ name: `Follow-up: ${c.name}`.slice(0, 200), tags: [tag] })
    .select("id")
    .single();
  revalidatePath("/dashboard/contacts");
  if (data) redirect(`/dashboard/contacts/campaigns/${data.id}`);
}
