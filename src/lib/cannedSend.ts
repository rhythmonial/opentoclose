import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { renderCanned } from "@/lib/cannedRender";

type Send = Parameters<typeof sendEmail>[0];

// Sends one of the site's automatic emails using its canned response
// (HQ > Emails), filled in with these values: the first line is the
// heading and a link on its own last line is the button. If there's no
// canned response for it, or it can't be read, the built-in wording
// (fallback) goes instead.
export async function sendCanned(key: string, values: Record<string, string>, fallback: Send) {
  let row: { subject: string; body: string; font: string } | null = null;
  try {
    const { data } = await createAdminClient().from("canned_emails").select("subject, body, font").eq("key", key).maybeSingle();
    row = data;
  } catch {
    row = null;
  }
  if (!row || !row.body.trim()) return sendEmail(fallback);

  await sendEmail({ ...fallback, ...renderCanned(row, values, fallback) });
}
