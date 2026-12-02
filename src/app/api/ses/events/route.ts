import { createVerify } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// Amazon SES delivery reports, sent through an SNS topic: delivered,
// bounced, marked as spam, opened and clicked. Each message is checked
// against Amazon's signature before anything is recorded.

type SnsMessage = {
  Type: string;
  MessageId: string;
  Token?: string;
  TopicArn: string;
  Subject?: string;
  Message: string;
  SubscribeURL?: string;
  Timestamp: string;
  SignatureVersion: string;
  Signature: string;
  SigningCertURL: string;
};

const certs = new Map<string, string>();

async function verified(m: SnsMessage) {
  try {
    const certUrl = new URL(m.SigningCertURL);
    if (certUrl.protocol !== "https:" || !/^sns\.[a-z0-9-]+\.amazonaws\.com$/.test(certUrl.hostname)) return false;
    // Only our topic (when it's set).
    if (process.env.AWS_SES_EVENTS_TOPIC_ARN && m.TopicArn !== process.env.AWS_SES_EVENTS_TOPIC_ARN) return false;
    let pem = certs.get(m.SigningCertURL);
    if (!pem) {
      const res = await fetch(m.SigningCertURL);
      if (!res.ok) return false;
      pem = await res.text();
      certs.set(m.SigningCertURL, pem);
    }
    const keys =
      m.Type === "Notification"
        ? ["Message", "MessageId", "Subject", "Timestamp", "TopicArn", "Type"]
        : ["Message", "MessageId", "SubscribeURL", "Timestamp", "Token", "TopicArn", "Type"];
    const text = keys
      .filter((k) => m[k as keyof SnsMessage] !== undefined)
      .map((k) => `${k}\n${m[k as keyof SnsMessage]}\n`)
      .join("");
    const v = createVerify(m.SignatureVersion === "2" ? "RSA-SHA256" : "RSA-SHA1");
    v.update(text, "utf8");
    return v.verify(pem, m.Signature, "base64");
  } catch {
    return false;
  }
}

type SesEvent = {
  eventType?: string;
  notificationType?: string;
  mail?: { messageId?: string; destination?: string[] };
  bounce?: { bounceType?: string; bouncedRecipients?: { emailAddress?: string }[] };
  complaint?: { complainedRecipients?: { emailAddress?: string }[] };
};

export async function POST(request: Request) {
  let m: SnsMessage;
  try {
    m = JSON.parse(await request.text());
  } catch {
    return new NextResponse("Bad request", { status: 400 });
  }
  if (!(await verified(m))) return new NextResponse("Forbidden", { status: 403 });

  // Connecting the topic: Amazon asks us to confirm once.
  if (m.Type === "SubscriptionConfirmation" && m.SubscribeURL) {
    const url = new URL(m.SubscribeURL);
    if (url.protocol === "https:" && /^sns\.[a-z0-9-]+\.amazonaws\.com$/.test(url.hostname)) await fetch(url);
    return new NextResponse("Confirmed");
  }
  if (m.Type !== "Notification") return new NextResponse("OK");

  let e: SesEvent;
  try {
    e = JSON.parse(m.Message);
  } catch {
    return new NextResponse("OK");
  }
  const type = e.eventType ?? e.notificationType;
  const messageId = e.mail?.messageId;
  if (!type || !messageId) return new NextResponse("OK");

  const db = createAdminClient();
  const now = new Date().toISOString();
  const { data: send } = await db.from("email_sends").select("id, contact_id, status, opened_at").eq("message_id", messageId).maybeSingle();
  const contactEmails = (list?: { emailAddress?: string }[]) =>
    (list ?? []).map((r) => r.emailAddress?.toLowerCase()).filter((x): x is string => Boolean(x));

  switch (type) {
    case "Delivery":
      if (send && send.status === "sent") await db.from("email_sends").update({ status: "delivered", delivered_at: now }).eq("id", send.id);
      break;
    case "Bounce":
      // Only a permanent bounce (no such address) stops future emails.
      if (e.bounce?.bounceType === "Permanent") {
        if (send) await db.from("email_sends").update({ status: "bounced", bounced_at: now }).eq("id", send.id);
        for (const email of contactEmails(e.bounce.bouncedRecipients)) {
          await db.from("email_contacts").update({ bounced_at: now, updated_at: now }).ilike("email", email).is("bounced_at", null);
        }
      }
      break;
    case "Complaint":
      if (send) await db.from("email_sends").update({ status: "complained" }).eq("id", send.id);
      for (const email of contactEmails(e.complaint?.complainedRecipients)) {
        await db
          .from("email_contacts")
          .update({ complained_at: now, unsubscribed_at: now, updated_at: now })
          .ilike("email", email)
          .is("complained_at", null);
      }
      break;
    case "Open":
      if (send) await db.from("email_sends").update({ opened_at: now }).eq("id", send.id).is("opened_at", null);
      break;
    case "Click":
      if (send) {
        await db.from("email_sends").update({ clicked_at: now }).eq("id", send.id).is("clicked_at", null);
        // A click means it was opened, even if images were off.
        if (!send.opened_at) await db.from("email_sends").update({ opened_at: now }).eq("id", send.id).is("opened_at", null);
      }
      break;
  }
  return new NextResponse("OK");
}
