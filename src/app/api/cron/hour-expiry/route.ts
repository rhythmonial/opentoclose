import { createAdminClient } from "@/lib/supabase/admin";
import { hoursUsedBy, withRemaining } from "@/lib/hourLots";
import { SUPPORT_INBOX } from "@/lib/email";
import { sendCanned } from "@/lib/cannedSend";
import { backfillContactPayments, syncRecentRefunds } from "@/lib/contactPayments";
import { runRepeatingLaunches } from "@/lib/templateLaunch";
import { ensureExpenseTasks } from "@/lib/expenses";

// Run daily by Vercel (vercel.json). Hours are good for 12 months: a month
// before a batch runs out with hours left, Josie gets an email; when it runs
// out, what's left is taken off the account (and she's told). Also, once,
// puts payments already in Stripe onto their contacts, and every day picks
// up recent refunds. With
// CRON_SECRET set, only Vercel's own call is accepted.
const WARN_DAYS = 30;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const hrs = (n: number) => `${Number(n.toFixed(2))} hr${n === 1 ? "" : "s"}`;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const db = createAdminClient();
  // Repeating task templates due today.
  await runRepeatingLaunches(db).catch(() => undefined);
  // This month's expense tasks.
  await ensureExpenseTasks(db).catch(() => undefined);
  const now = new Date();
  const warnBy = new Date(now.getTime() + WARN_DAYS * 86400000).toISOString();
  // Accounts with a batch that's due a warning or has run out.
  const { data: due } = await db
    .from("hour_lots")
    .select("client_account_id")
    .is("expired_at", null)
    .lte("expires_at", warnBy);
  const accountIds = [...new Set((due ?? []).map((l) => l.client_account_id))];

  const warnings: string[] = [];
  const expired: string[] = [];
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.tcoptimize.com";
  for (const accountId of accountIds) {
    const [{ data: account }, { data: lots }, used] = await Promise.all([
      db.from("client_accounts").select("name, hours_purchased").eq("id", accountId).single(),
      db.from("hour_lots").select("*").eq("client_account_id", accountId),
      hoursUsedBy(db, accountId),
    ]);
    if (!account) continue;
    let takeOff = 0;
    for (const lot of withRemaining(lots ?? [], used)) {
      if (lot.expired_at) continue;
      if (lot.expires_at <= now.toISOString()) {
        await db
          .from("hour_lots")
          .update({ expired_hours: lot.remaining, expired_at: now.toISOString() })
          .eq("id", lot.id);
        if (lot.remaining > 0) {
          takeOff += lot.remaining;
          expired.push(`${account.name}: ${hrs(lot.remaining)} expired on ${day(lot.expires_at)} (bought ${day(lot.purchased_at)}).`);
        }
      } else if (!lot.warned_at && lot.expires_at <= warnBy) {
        await db.from("hour_lots").update({ warned_at: now.toISOString() }).eq("id", lot.id);
        if (lot.remaining > 0) {
          warnings.push(
            `${account.name}: ${hrs(lot.remaining)} expire on ${day(lot.expires_at)} (bought ${day(lot.purchased_at)}).\n${site}/dashboard/clients/${accountId}`,
          );
        }
      }
    }
    if (takeOff > 0) {
      await db
        .from("client_accounts")
        .update({ hours_purchased: Math.max(0, Number(account.hours_purchased) - takeOff) })
        .eq("id", accountId);
    }
  }

  if (warnings.length || expired.length) {
    await sendCanned(
    "auto_hours_expiring",
    {
        status: warnings.length ? "Setup hours expiring soon" : "Setup hours expired",
        count: String(warnings.length || expired.length),
        heading: warnings.length ? "Setup hours expire in a month" : "Setup hours expired",
        list: [
          warnings.length ? `These clients have hours that run out in about a month:\n\n${warnings.join("\n\n")}` : "",
          expired.length ? `These ran out and were taken off their accounts:\n\n${expired.join("\n")}` : "",
        ]
          .filter(Boolean)
          .join("\n\n"),
        link: `${site}/dashboard/clients`,
      },
    {
      to: SUPPORT_INBOX,
      subject: warnings.length ? `Setup hours expiring soon (${warnings.length})` : `Setup hours expired (${expired.length})`,
      heading: warnings.length ? "Setup hours expire in a month" : "Setup hours expired",
      body: [
        warnings.length ? `These clients have hours that run out in about a month:\n\n${warnings.join("\n\n")}` : "",
        expired.length ? `These ran out and were taken off their accounts:\n\n${expired.join("\n")}` : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
      ctaLabel: "Open Clients",
      ctaUrl: `${site}/dashboard/clients`,
    });
  }
  // Once: payments already in Stripe onto their contacts.
  let backfilled: number | null = null;
  try {
    backfilled = await backfillContactPayments(db);
  } catch (err) {
    console.error("Couldn't backfill contact payments:", err);
  }
  // Refunds from the last few days onto their contacts' payments.
  let refunds = 0;
  try {
    refunds = await syncRecentRefunds(db);
  } catch (err) {
    console.error("Couldn't sync refunds:", err);
  }
  return Response.json({ accounts: accountIds.length, warnings: warnings.length, expired: expired.length, backfilled, refunds });
}
