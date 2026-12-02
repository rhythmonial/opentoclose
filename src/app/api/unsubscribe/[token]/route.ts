import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// One-click unsubscribe (RFC 8058): Gmail and Yahoo's "Unsubscribe" button
// posts here. Opening it in a browser goes to the unsubscribe page.
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (/^[0-9a-f-]{36}$/i.test(token)) {
    await createAdminClient()
      .from("email_contacts")
      .update({ unsubscribed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("unsubscribe_token", token)
      .is("unsubscribed_at", null);
  }
  return new NextResponse("Unsubscribed", { status: 200 });
}

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return NextResponse.redirect(new URL(`/unsubscribe/${token}`, request.url));
}
