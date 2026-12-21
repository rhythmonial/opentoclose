import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/site-origin";
import { connectYouTube } from "@/lib/youtube";

// Google sends the dev back here after "Connect YouTube".
export async function GET(request: NextRequest) {
  const origin = await siteOrigin();
  let saved: { state?: string; back?: string } = {};
  try {
    saved = JSON.parse(request.cookies.get("yt_oauth")?.value ?? "{}");
  } catch {}
  const back = saved.back?.startsWith("/dashboard/") ? saved.back : "/dashboard/resources?view=production";
  const done = (result: string) => {
    const url = new URL(back, origin);
    url.searchParams.set("youtube", result);
    const res = NextResponse.redirect(url);
    res.cookies.delete({ name: "yt_oauth", path: "/api/youtube" });
    return res;
  };

  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  if (params.get("error") || !code) return done("cancelled");
  if (!saved.state || params.get("state") !== saved.state) return done("error");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: profile } = user
    ? await supabase.from("profiles").select("role").eq("id", user.id).single()
    : { data: null };
  if (profile?.role !== "dev") return done("error");

  try {
    await connectYouTube(origin, code);
    return done("connected");
  } catch (err) {
    console.error("YouTube connect failed:", err);
    return done("error");
  }
}
