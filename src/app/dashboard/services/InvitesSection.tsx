import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { InviteCreateForm } from "@/components/InviteCreateForm";
import { CopyLinkButton } from "@/components/CopyLinkButton";
import { UrlDetails } from "@/components/UrlDetails";
import { siteOrigin } from "@/lib/site-origin";
import { setCouponActive } from "../coupon-actions";

// Finance > Services > Invites (collapsed; open in the address, ?invites=):
// free-month invite links and who claimed them.
export async function InvitesSection({ open }: { open: boolean }) {
  const supabase = await createClient();
  const [{ data: invites }, { data: redemptions }, { data: inviteAccounts }] = await Promise.all([
    supabase.from("coupons").select("*").eq("is_invite", true).order("created_at", { ascending: false }).limit(50),
    supabase.from("coupon_redemptions").select("coupon_id, client_account_id, redeemed_at"),
    supabase.from("client_accounts").select("id, name"),
  ]);
  const origin = await siteOrigin();
  return (
    <UrlDetails param="invites" open={open} className="mt-8 rounded-xl border border-border bg-surface p-4">
      <summary className="cursor-pointer font-display text-lg font-bold text-ink">
        Invites <span className="font-sans text-sm font-normal text-ink-faint">({(invites ?? []).length})</span>
      </summary>
      <div className="mt-2">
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
      </div>
    </UrlDetails>
  );
}
