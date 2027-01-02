"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isYmd } from "@/lib/audits";
import { PLATFORMS, VIDEO_STATUSES } from "@/lib/socials";
import { deleteFile, isS3Key } from "@/lib/s3";
import { customViewers } from "@/lib/customViewers";


async function dev() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  return profile?.role === "dev" ? supabase : null;
}

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const orNull = (v: string) => (v === "" ? null : v);
const count = (f: FormData, k: string) => Math.max(0, Math.trunc(Number(f.get(k))) || 0);
const ymd = (f: FormData, k: string) => {
  const v = text(f, k);
  return isYmd(v) ? v : null;
};
const refresh = () => {
  revalidatePath("/dashboard/socials");
  revalidatePath("/dashboard/production");
  revalidatePath("/dashboard/content");
  revalidatePath("/dashboard/library");
  revalidatePath("/resources");
};
const KINDS = ["video", "document", "link"];
const kindOf = (f: FormData) => (KINDS.includes(text(f, "kind")) ? text(f, "kind") : "video");
const RESOURCE_CATEGORIES = ["training", "replay", "faq", "custom"];
const FILES = "resource-files";

// Deletes an uploaded file from wherever it lives.
async function removeFile(supabase: NonNullable<Awaited<ReturnType<typeof dev>>>, path: string) {
  if (isS3Key(path)) await deleteFile(path);
  else await supabase.storage.from(FILES).remove([path]);
}

export async function addVideo(formData: FormData) {
  const supabase = await dev();
  const title = text(formData, "title");
  if (!supabase || !title) return;
  const status = text(formData, "status");
  await supabase.from("social_videos").insert({
    title,
    status: (VIDEO_STATUSES as readonly string[]).includes(status) ? status : "idea",
    kind: kindOf(formData),
    posting_date: ymd(formData, "posting_date"),
  });
  refresh();
}

export async function saveVideo(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  const title = text(formData, "title");
  if (!supabase || !id || !title) return;
  // Status isn't set here: it's the select beside the title (or posting).
  const { data: before } = await supabase
    .from("social_videos")
    .select("file_path, resource_item_id")
    .eq("id", id)
    .maybeSingle();
  if (!before) return;
  // An uploaded file only counts if it's one of the site's own keys: in S3
  // (videos/… or documents/…) or, from before S3, the public bucket.
  const rawPath = text(formData, "file_path");
  const filePath = isS3Key(rawPath) || /^[0-9a-f-]{36}\/[^/]+$/i.test(rawPath) ? rawPath : null;
  const sourceUrl = orNull(text(formData, "source_url"));
  // The thumbnail: an image in the public bucket (or a pasted image link).
  const thumb = text(formData, "thumbnail_url");
  const thumbnailUrl = /^https:\/\//.test(thumb) ? thumb.slice(0, 1000) : null;

  // Published to the Resource Center: keep its resource in step (title, link,
  // description, tab); "Not published" takes it out.
  const category = text(formData, "resource_category");
  // A Custom video is for the contacts picked; without one it isn't published.
  const viewers = category === "custom" ? await customViewers(supabase, formData, "resource_contacts") : null;
  const publish = RESOURCE_CATEGORIES.includes(category) && (!viewers || viewers.viewer_emails.length > 0);
  let resourceId = before.resource_item_id;
  if (publish) {
    const fields = {
      title,
      url: sourceUrl,
      body: orNull(text(formData, "resource_body")),
      category,
      contact_ids: viewers?.contact_ids ?? [],
      viewer_emails: viewers?.viewer_emails ?? [],
      // A private S3 file is played through a link the page signs.
      file_key: filePath && isS3Key(filePath) ? filePath : null,
      thumbnail_url: thumbnailUrl,
    };
    const { data: existing } = resourceId
      ? await supabase.from("resource_items").select("id, category").eq("id", resourceId).maybeSingle()
      : { data: null };
    if (existing) {
      const moved = existing.category !== category;
      const { data: last } = moved
        ? await supabase.from("resource_items").select("sort_order").eq("category", category).order("sort_order", { ascending: false }).limit(1).maybeSingle()
        : { data: null };
      await supabase
        .from("resource_items")
        .update(moved ? { ...fields, sort_order: (last?.sort_order ?? 0) + 1 } : fields)
        .eq("id", existing.id);
    } else {
      const { data: last } = await supabase
        .from("resource_items")
        .select("sort_order")
        .eq("category", category)
        .order("sort_order", { ascending: false })
        .limit(1)
        .maybeSingle();
      const { data: made } = await supabase
        .from("resource_items")
        .insert({ ...fields, sort_order: (last?.sort_order ?? 0) + 1 })
        .select("id")
        .single();
      resourceId = made?.id ?? null;
    }
  } else if (resourceId) {
    await supabase.from("resource_items").delete().eq("id", resourceId);
    resourceId = null;
  }

  await supabase
    .from("social_videos")
    .update({
      title,
      kind: kindOf(formData),
      file_path: filePath,
      thumbnail_url: thumbnailUrl,
      resource_item_id: resourceId,

      topic: orNull(text(formData, "topic")),
      hook: orNull(text(formData, "hook")),
      script: orNull(text(formData, "script").slice(0, 50000)),
      posting_date: ymd(formData, "posting_date"),
      captions: formData.getAll("captions").map((c) => String(c).trim()).filter(Boolean).slice(0, 50),
      hashtags: formData.getAll("hashtags").map((c) => String(c).trim()).filter(Boolean).slice(0, 100),
      cta: orNull(text(formData, "cta")),
      notes: orNull(text(formData, "notes")),
      source_url: sourceUrl,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  // A replaced (or removed) upload is deleted.
  if (before.file_path && before.file_path !== filePath) await removeFile(supabase, before.file_path);
  refresh();
}

export async function setVideoStatus(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  const status = text(formData, "status");
  if (!supabase || !id || !(VIDEO_STATUSES as readonly string[]).includes(status)) return;
  await supabase.from("social_videos").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
  refresh();
}

export async function deleteVideo(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  if (!supabase || !id) return;
  const { data: v } = await supabase
    .from("social_videos")
    .select("file_path, resource_item_id")
    .eq("id", id)
    .maybeSingle();
  await supabase.from("social_videos").delete().eq("id", id);
  if (v?.resource_item_id) await supabase.from("resource_items").delete().eq("id", v.resource_item_id);
  if (v?.file_path) await removeFile(supabase, v.file_path);
  refresh();
}

// One platform's version of a video: where and when it's going out, its
// link, and the latest numbers. Posting it marks the video posted.
export async function savePost(formData: FormData) {
  const supabase = await dev();
  const videoId = text(formData, "video_id");
  const platform = text(formData, "platform");
  if (!supabase || !videoId || !(PLATFORMS as readonly string[]).includes(platform)) return;
  const postedDate = ymd(formData, "posted_date");
  await supabase.from("social_posts").upsert(
    {
      video_id: videoId,
      platform,
      post_url: orNull(text(formData, "post_url")),
      planned_date: ymd(formData, "planned_date"),
      posted_date: postedDate,
      views: count(formData, "views"),
      likes: count(formData, "likes"),
      comments: count(formData, "comments"),
      shares: count(formData, "shares"),
      clicks: count(formData, "clicks"),
      stats_updated_at: new Date().toISOString(),
    },
    { onConflict: "video_id,platform" },
  );
  if (postedDate) {
    await supabase.from("social_videos").update({ status: "posted", updated_at: new Date().toISOString() }).eq("id", videoId);
  }
  refresh();
}

// Posting > "Log where it was posted": records the platform, date and link
// (keeping any numbers already there) and marks the item posted.
export async function logPost(formData: FormData) {
  const supabase = await dev();
  const videoId = text(formData, "video_id");
  const platform = text(formData, "platform");
  const postedDate = ymd(formData, "posted_date");
  if (!supabase || !videoId || !postedDate || !(PLATFORMS as readonly string[]).includes(platform)) return;
  const url = orNull(text(formData, "post_url"));
  await supabase.from("social_posts").upsert(
    { video_id: videoId, platform, posted_date: postedDate, ...(url ? { post_url: url } : {}) },
    { onConflict: "video_id,platform" },
  );
  await supabase.from("social_videos").update({ status: "posted", updated_at: new Date().toISOString() }).eq("id", videoId);
  refresh();
}

// Puts a video on the calendar: sets just the planned date for a platform
// (a post that already exists keeps its link and numbers).
export async function planPost(formData: FormData) {
  const supabase = await dev();
  const videoId = text(formData, "video_id");
  const platforms = formData
    .getAll("platform")
    .map(String)
    .filter((p) => (PLATFORMS as readonly string[]).includes(p));
  const plannedDate = ymd(formData, "planned_date");
  if (!supabase || !videoId || !plannedDate || platforms.length === 0) return;
  await supabase.from("social_posts").upsert(
    platforms.map((platform) => ({ video_id: videoId, platform, planned_date: plannedDate })),
    { onConflict: "video_id,platform" },
  );
  refresh();
}

export async function deletePost(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  if (!supabase || !id) return;
  await supabase.from("social_posts").delete().eq("id", id);
  refresh();
}

// The Facebook group's activity for a day (one entry per day).
export async function saveGroupDay(formData: FormData) {
  const supabase = await dev();
  const day = ymd(formData, "log_date");
  if (!supabase || !day) return;
  await supabase.from("social_group_log").upsert(
    {
      log_date: day,
      posts_made: count(formData, "posts_made"),
      replies: count(formData, "replies"),
      members: String(formData.get("members") ?? "").trim() === "" ? null : count(formData, "members"),
      notes: orNull(text(formData, "notes")),
    },
    { onConflict: "log_date" },
  );
  refresh();
}

export async function deleteGroupDay(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  if (!supabase || !id) return;
  await supabase.from("social_group_log").delete().eq("id", id);
  refresh();
}

// Facebook group members to follow up with.
export async function addMember(formData: FormData) {
  const supabase = await dev();
  const name = text(formData, "name");
  if (!supabase || !name) return;
  await supabase.from("social_group_members").insert({
    name,
    profile_url: orNull(text(formData, "profile_url")),
    note: orNull(text(formData, "note")),
  });
  refresh();
}

export async function setMemberStatus(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  const status = text(formData, "status") === "followed_up" ? "followed_up" : "to_follow_up";
  if (!supabase || !id) return;
  await supabase.from("social_group_members").update({ status }).eq("id", id);
  refresh();
}

export async function deleteMember(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  if (!supabase || !id) return;
  await supabase.from("social_group_members").delete().eq("id", id);
  refresh();
}

// A group member who's worth a conversation becomes a lead (an email is
// needed to make one).
export async function makeLeadFromMember(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  const email = text(formData, "email").toLowerCase();
  if (!supabase || !id || !email) return;
  const { data: member } = await supabase.from("social_group_members").select("*").eq("id", id).single();
  if (!member || member.lead_id) return;
  const { data: lead } = await supabase
    .from("leads")
    .insert({
      name: member.name,
      email,
      phone: orNull(text(formData, "phone")),
      source: "facebook_group",
      heard_about: "Facebook group",
      notes: member.note,
    })
    .select("id")
    .single();
  if (lead) await supabase.from("social_group_members").update({ status: "lead", lead_id: lead.id }).eq("id", id);
  refresh();
  revalidatePath("/dashboard/contacts/leads");
}

// A lead that came from one of the posts.
export async function addLeadFromPost(formData: FormData) {
  const supabase = await dev();
  const postId = text(formData, "post_id");
  const name = text(formData, "name");
  const email = text(formData, "email").toLowerCase();
  if (!supabase || !postId || !name || !email) return;
  const { data: post } = await supabase.from("social_posts").select("platform, video_id").eq("id", postId).single();
  if (!post) return;
  const { data: video } = await supabase.from("social_videos").select("title").eq("id", post.video_id).single();
  const platform = post.platform === "youtube" ? "YouTube" : post.platform === "instagram" ? "Instagram" : "Facebook";
  await supabase.from("leads").insert({
    name,
    email,
    phone: orNull(text(formData, "phone")),
    source: "social",
    heard_about: platform,
    heard_about_detail: video?.title ?? null,
    social_post_id: postId,
  });
  refresh();
  revalidatePath("/dashboard/contacts/leads");
}
