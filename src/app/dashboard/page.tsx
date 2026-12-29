import Link from "next/link";
import { dashboardSections } from "./DashboardSections";
import { requireStaffPage } from "@/lib/staff";
import { createClient } from "@/lib/supabase/server";
import { InviteCreateForm } from "@/components/InviteCreateForm";
import { CopyLinkButton } from "@/components/CopyLinkButton";
import { siteOrigin } from "@/lib/site-origin";
import { setCouponActive } from "./coupon-actions";
import {
  SupportStatusBadge,
  SupportThread,
  type SupportMessage,
} from "@/components/SupportThread";
import { signSupportAttachments } from "@/lib/signSupportAttachments";

export default async function DashboardHome() {
  const me = await requireStaffPage();
  const supabase = await createClient();

  // Invite links and who claimed them.
  const [{ data: invites }, { data: redemptions }, { data: inviteAccounts }] = await Promise.all([
    supabase
      .from("coupons")
      .select("*")
      .eq("is_invite", true)
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("coupon_redemptions").select("coupon_id, client_account_id, redeemed_at"),
    supabase.from("client_accounts").select("id, name"),
  ]);
  const origin = await siteOrigin();

  const [{ data: accounts }, { data: profiles }, { data: steps }, { data: tickets }] = await Promise.all([
    supabase.from("client_accounts").select("*").order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, role, email, client_account_id").in("role", ["client_owner", "client_admin"]),
    supabase.from("setup_steps").select("id, path, title, phase, section, sort_order"),
    supabase
      .from("support_tickets")
      .select("*")
      .order("updated_at", { ascending: true }),
  ]);

  // --- Support ---
  const stepTitleById = new Map((steps ?? []).map((s) => [s.id, s.title]));
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));
  const accountNameById = new Map((accounts ?? []).map((a) => [a.id, a.name]));

  const ticketIds = (tickets ?? []).map((t) => t.id);
  const { data: ticketMessages } =
    ticketIds.length > 0
      ? await supabase
          .from("support_messages")
          .select("id, ticket_id, author_id, body, created_at, attachments")
          .in("ticket_id", ticketIds)
          .order("created_at")
      : { data: [] };

  const attachmentsByMessage = await signSupportAttachments(ticketMessages ?? []);
  const supportTickets = (tickets ?? []).map((t) => {
    const client = profileById.get(t.client_id);
    const accountName = client?.client_account_id
      ? accountNameById.get(client.client_account_id)
      : undefined;
    const messages: SupportMessage[] = (ticketMessages ?? [])
      .filter((m) => m.ticket_id === t.id)
      .map((m) => ({
        id: m.id,
        body: m.body,
        created_at: m.created_at,
        fromStaff: m.author_id !== t.client_id,
        attachments: attachmentsByMessage.get(m.id),
      }));

    return {
      ...t,
      accountName: accountName ?? "—",
      clientEmail: client?.email ?? "—",
      stepTitle: t.step_id ? stepTitleById.get(t.step_id) : undefined,
      messages,
    };
  });
  const openTickets = supportTickets.filter((t) => t.status === "open");
  const otherTickets = supportTickets
    .filter((t) => t.status !== "open")
    .reverse()
    .slice(0, 25);

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">
        Dashboard
      </h1>
      <p className="mt-1.5 text-sm text-ink-soft">
        Everything running through OTC Setup, at a glance.
      </p>

      {await dashboardSections({ userId: me.id, isDev: me.isDev })}

      <section className="mt-9">
        <h2 className="font-display text-lg font-bold text-ink">
          Support center
          {openTickets.length > 0 && (
            <span className="ml-2 rounded-full bg-danger px-2 py-0.5 align-middle font-caption text-xs font-bold text-white">
              {openTickets.length}
            </span>
          )}
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          Questions from clients, oldest first. Replying marks a question
          answered; a client reply reopens it.
        </p>

        <div className="mt-3 flex flex-col gap-3">
          {openTickets.map((t) => (
            <details
              key={t.id}
              open={t.status === "open"}
              className="rounded-xl border border-border bg-surface p-5"
            >
              <summary className="flex cursor-pointer items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[15px] font-bold text-ink">
                    {t.subject}
                  </div>
                  <div className="text-sm text-ink-soft">
                    {t.accountName} &middot; {t.clientEmail}
                  </div>
                  <div className="mt-0.5 text-xs text-ink-faint">
                    {t.stepTitle ? `${t.stepTitle} \u00b7 ` : ""}
                    Updated{" "}
                    {new Date(t.updated_at).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </div>
                </div>
                <SupportStatusBadge status={t.status} />
              </summary>
              <div className="mt-4 border-t border-border-soft pt-4">
                <SupportThread
                  ticketId={t.id}
                  status={t.status}
                  messages={t.messages}
                  viewerIsStaff
                  clientLabel={t.accountName}
                />
              </div>
            </details>
          ))}

          {openTickets.length === 0 && (
            <p className="rounded-xl border border-border bg-surface p-5 text-sm text-ink-soft">
              No open questions.
            </p>
          )}

          {otherTickets.length > 0 && (
            <details className="rounded-xl border border-border bg-surface">
              <summary className="cursor-pointer px-5 py-3.5 font-caption text-xs font-bold uppercase tracking-wide text-ink-faint">
                Answered &amp; resolved ({otherTickets.length})
              </summary>
              <div className="flex flex-col gap-3 border-t border-border-soft p-3">
                {otherTickets.map((t) => (
            <details
              key={t.id}
              open={t.status === "open"}
              className="rounded-xl border border-border bg-surface p-5"
            >
              <summary className="flex cursor-pointer items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[15px] font-bold text-ink">
                    {t.subject}
                  </div>
                  <div className="text-sm text-ink-soft">
                    {t.accountName} &middot; {t.clientEmail}
                  </div>
                  <div className="mt-0.5 text-xs text-ink-faint">
                    {t.stepTitle ? `${t.stepTitle} \u00b7 ` : ""}
                    Updated{" "}
                    {new Date(t.updated_at).toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </div>
                </div>
                <SupportStatusBadge status={t.status} />
              </summary>
              <div className="mt-4 border-t border-border-soft pt-4">
                <SupportThread
                  ticketId={t.id}
                  status={t.status}
                  messages={t.messages}
                  viewerIsStaff
                  clientLabel={t.accountName}
                />
              </div>
            </details>
          ))}
              </div>
            </details>
          )}
        </div>
      </section>

      <section className="mt-9">
        <h2 className="font-display text-lg font-bold text-ink">Invites</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Links for a free month of access (no card). A one-person link works once, so sharing it
          doesn&rsquo;t pass it on. A group link is for a mass email: anyone with it can sign up
          and claim it once per account, up to an optional limit or last day. When the free time
          ends they&rsquo;re back to no plan and asked to subscribe.
        </p>
        <div className="mt-4 rounded-xl border border-border bg-surface p-5">
          <InviteCreateForm />
        </div>
        {(invites ?? []).length > 0 && (
          <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead>
                <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                  <th className="px-5 py-3">For</th>
                  <th className="px-5 py-3">Free days</th>
                  <th className="px-5 py-3">Created</th>
                  <th className="px-5 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {(invites ?? []).map((c) => {
                  const claims = (redemptions ?? []).filter((r) => r.coupon_id === c.id);
                  const claim = claims[0];
                  const isGroup = c.max_redemptions !== 1;
                  const nameOf = (accountId: string) =>
                    (inviteAccounts ?? []).find((a) => a.id === accountId)?.name ?? "a client";
                  const day = (iso: string) =>
                    new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
                  const expired = Boolean(c.expires_at && new Date(c.expires_at) < new Date());
                  const full = Boolean(c.max_redemptions && claims.length >= c.max_redemptions);
                  const usable = c.active && !expired && !full;
                  const controls = (
                    <form action={setCouponActive} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="active" value={String(!c.active)} />
                      {usable && <CopyLinkButton link={`${origin}/invite/${c.code}`} />}
                      <button type="submit" className="text-xs font-semibold text-accent hover:underline">
                        {c.active ? "Turn off" : "Turn on"}
                      </button>
                    </form>
                  );
                  return (
                    <tr key={c.id} className="border-b border-border-soft align-top last:border-0">
                      <td className="px-5 py-3 font-semibold text-ink">
                        {c.note ?? "—"}
                        {isGroup && (
                          <span className="ml-2 rounded-full bg-gold/30 px-2 py-0.5 align-middle font-caption text-[10px] font-bold uppercase tracking-wide text-navy">
                            Group
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-ink-soft">{c.free_days}</td>
                      <td className="px-5 py-3 text-ink-soft">{day(c.created_at)}</td>
                      <td className="px-5 py-3">
                        {isGroup ? (
                          <div className="flex flex-col gap-1.5">
                            <span className="text-sm text-ink">
                              <span className="font-semibold">
                                {claims.length}
                                {c.max_redemptions ? ` / ${c.max_redemptions}` : ""}
                              </span>{" "}
                              claimed
                              {!c.active
                                ? " · Off"
                                : expired
                                  ? " · Ended"
                                  : full
                                    ? " · Full"
                                    : c.expires_at
                                      ? ` · until ${day(c.expires_at)}`
                                      : ""}
                            </span>
                            {claims.length > 0 && (
                              <span className="text-xs text-ink-soft">
                                {claims
                                  .slice(0, 5)
                                  .map((r) => nameOf(r.client_account_id))
                                  .join(", ")}
                                {claims.length > 5 ? ` and ${claims.length - 5} more` : ""}
                              </span>
                            )}
                            {controls}
                          </div>
                        ) : claim ? (
                          <span className="text-sm text-success">
                            Claimed by{" "}
                            <Link
                              href={`/dashboard/clients/${claim.client_account_id}`}
                              className="font-semibold hover:underline"
                            >
                              {nameOf(claim.client_account_id)}
                            </Link>{" "}
                            on {day(claim.redeemed_at)}
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full px-2.5 py-1 font-caption text-[11px] font-bold uppercase tracking-wide ${
                                c.active ? "bg-accent-soft text-accent" : "bg-border-soft text-ink-faint"
                              }`}
                            >
                              {c.active ? "Not used yet" : "Off"}
                            </span>
                            {controls}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
