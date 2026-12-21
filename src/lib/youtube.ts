import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptCredential, encryptCredential } from "@/lib/auditCredentials";

// Posting to YouTube from Production. The channel is connected once with
// Google sign-in; the refresh token is kept encrypted in `integrations`, and
// each upload gets a fresh hour-long access token. The browser then sends
// the video straight to YouTube (a server function would time out on big
// files).

const SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  // To show which channel is connected.
  "https://www.googleapis.com/auth/youtube.readonly",
];

// Trimmed: a space or line break pasted into Vercel with a key makes
// Google answer "OAuth client was not found".
const clientId = () => (process.env.YOUTUBE_CLIENT_ID ?? "").trim();
const clientSecret = () => (process.env.YOUTUBE_CLIENT_SECRET ?? "").trim();

export function youtubeConfigured() {
  return Boolean(clientId() && clientSecret());
}

export const youtubeRedirectUri = (origin: string) => `${origin}/api/youtube/callback`;

export function youtubeAuthUrl(origin: string, state: string) {
  const params = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: youtubeRedirectUri(origin),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    // Always hand back a refresh token, even when reconnecting.
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId(),
      client_secret: clientSecret(),
      ...body,
    }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description ?? data.error ?? `Google answered ${res.status}.`);
  }
  return data;
}

async function channelTitle(accessToken: string) {
  const res = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { items?: { snippet?: { title?: string } }[] };
  return data.items?.[0]?.snippet?.title ?? null;
}

// After Google sign-in: trade the code for tokens and save the channel.
export async function connectYouTube(origin: string, code: string) {
  const tokens = await tokenRequest({
    code,
    grant_type: "authorization_code",
    redirect_uri: youtubeRedirectUri(origin),
  });
  if (!tokens.refresh_token) throw new Error("Google didn't send a refresh token. Try connecting again.");
  const name = await channelTitle(tokens.access_token!);
  const { error } = await createAdminClient()
    .from("integrations")
    .upsert({
      provider: "youtube",
      account_name: name,
      refresh_token: encryptCredential(tokens.refresh_token),
      connected_at: new Date().toISOString(),
    });
  if (error) throw new Error(error.message);
  return name;
}

export async function youtubeConnection() {
  const { data } = await createAdminClient()
    .from("integrations")
    .select("account_name, connected_at")
    .eq("provider", "youtube")
    .maybeSingle();
  return data;
}

export async function youtubeAccessToken() {
  const { data } = await createAdminClient()
    .from("integrations")
    .select("refresh_token")
    .eq("provider", "youtube")
    .maybeSingle();
  const refresh = decryptCredential(data?.refresh_token ?? null);
  if (!refresh) throw new Error("YouTube isn't connected.");
  const tokens = await tokenRequest({ refresh_token: refresh, grant_type: "refresh_token" });
  return tokens.access_token!;
}

export async function disconnectYouTube() {
  const db = createAdminClient();
  const { data } = await db.from("integrations").select("refresh_token").eq("provider", "youtube").maybeSingle();
  const refresh = decryptCredential(data?.refresh_token ?? null);
  if (refresh) {
    await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refresh)}`, { method: "POST" }).catch(
      () => {},
    );
  }
  await db.from("integrations").delete().eq("provider", "youtube");
}
