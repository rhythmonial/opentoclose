"use server";

import { randomUUID } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { s3Configured, uploadUrl } from "@/lib/s3";

export type UploadStart =
  | { ok: true; key: string; url: string }
  | { ok: false; notConfigured?: boolean; error: string };

// Starts an upload to S3 for a Production item: returns where the browser
// sends the file and the key it's saved under.
export async function startUpload(input: { fileName: string; contentType: string; size: number }): Promise<UploadStart> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev") return { ok: false, error: "Only staff can upload here." };
  if (!s3Configured()) return { ok: false, notConfigured: true, error: "S3 isn't set up here." };
  if (!(input.size > 0) || input.size > 5 * 1024 ** 3) return { ok: false, error: "Files can be up to 5 GB." };

  const type = input.contentType || "application/octet-stream";
  const folder = type.startsWith("video/") ? "videos" : "documents";
  const name = input.fileName.replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "-").slice(-120) || "file";
  const key = `${folder}/${randomUUID()}/${name}`;
  try {
    return { ok: true, key, url: await uploadUrl(key, type) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Couldn't start the upload." };
  }
}
