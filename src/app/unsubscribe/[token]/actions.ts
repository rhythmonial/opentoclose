"use server";

import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f-]{36}$/i;

// Unsubscribes (or resubscribes) whoever the link belongs to.
export async function setSubscription(token: string, subscribe: boolean) {
  if (!UUID.test(token)) redirect("/");
  await createAdminClient()
    .from("email_contacts")
    .update({ unsubscribed_at: subscribe ? null : new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("unsubscribe_token", token);
  redirect(`/unsubscribe/${token}?done=${subscribe ? "resubscribed" : "unsubscribed"}`);
}
