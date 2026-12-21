import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/site-origin";
import { youtubeAuthUrl, youtubeConfigured } from "@/lib/youtube";

// "Connect YouTube" in Production: sends the dev to Google sign-in. The
// callback checks the state saved here and returns to `back`.
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = user
    ? await supabase.from("profiles").select("role").eq("id", user.id).single()
    : { data: null };
  if (profile?.role !== "dev") return new Response("Not allowed", { status: 403 });
  if (!youtubeConfigured()) return new Response("YouTube isn't set up yet.", { status: 400 });

  const rawBack = request.nextUrl.searchParams.get("back") ?? "";
  const back = rawBack.startsWith("/dashboard/") ? rawBack : "/dashboard/resources?view=production";
  const state = randomUUID();
  const res = NextResponse.redirect(youtubeAuthUrl(await siteOrigin(), state));
  res.cookies.set("yt_oauth", JSON.stringify({ state, back }), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 600,
    path: "/api/youtube",
  });
  return res;
}
