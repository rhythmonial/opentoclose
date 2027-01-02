"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { disconnectYouTube, youtubeAccessToken } from "@/lib/youtube";

async function dev() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  return profile?.role === "dev" ? supabase : null;
}

// An hour-long token for the browser to send one video to YouTube.
export async function youtubeUploadToken(): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  if (!(await dev())) return { ok: false, error: "Not allowed." };
  try {
    return { ok: true, token: await youtubeAccessToken() };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Couldn't reach YouTube." };
  }
}

// After an upload: the YouTube entry under Posted gets the link, and the
// posted date (or, for a scheduled one, the planned date).
export async function recordYouTubePost(videoId: string, youtubeId: string, publishDate: string | null) {
  const supabase = await dev();
  if (!supabase || !/^[\w-]{6,20}$/.test(youtubeId)) return;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  await supabase.from("social_posts").upsert(
    {
      video_id: videoId,
      platform: "youtube",
      post_url: `https://www.youtube.com/watch?v=${youtubeId}`,
      ...(publishDate ? { planned_date: publishDate } : { posted_date: today }),
    },
    { onConflict: "video_id,platform" },
  );
  if (!publishDate) {
    await supabase.from("social_videos").update({ status: "posted", updated_at: new Date().toISOString() }).eq("id", videoId);
  }
  revalidatePath("/dashboard/production");
  revalidatePath("/dashboard/content");
  revalidatePath("/dashboard/socials");
}

export async function disconnectYouTubeAction() {
  if (!(await dev())) return;
  await disconnectYouTube();
  revalidatePath("/dashboard/production");
  revalidatePath("/dashboard/content");
}
