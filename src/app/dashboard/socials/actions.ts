"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isYmd } from "@/lib/audits";
import { PLATFORMS, VIDEO_STATUSES } from "@/lib/socials";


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
const refresh = () => revalidatePath("/dashboard/socials");

export async function addVideo(formData: FormData) {
  const supabase = await dev();
  const title = text(formData, "title");
  if (!supabase || !title) return;
  const status = text(formData, "status");
  await supabase.from("social_videos").insert({
    title,
    status: (VIDEO_STATUSES as readonly string[]).includes(status) ? status : "idea",
    notes: orNull(text(formData, "notes")),
  });
  refresh();
}

export async function saveVideo(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  const title = text(formData, "title");
  if (!supabase || !id || !title) return;
  const status = text(formData, "status");
  await supabase
    .from("social_videos")
    .update({
      title,
      status: (VIDEO_STATUSES as readonly string[]).includes(status) ? status : "idea",
      topic: orNull(text(formData, "topic")),
      hook: orNull(text(formData, "hook")),
      caption: orNull(text(formData, "caption")),
      notes: orNull(text(formData, "notes")),
      source_url: orNull(text(formData, "source_url")),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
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
  await supabase.from("social_videos").delete().eq("id", id);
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
      new_members: count(formData, "new_members"),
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
