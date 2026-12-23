import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { TopNav } from "@/components/TopNav";
import { StaffNav } from "@/components/StaffNav";
import { signOut } from "@/app/login/actions";
import { getSandboxTier } from "@/lib/devSandbox";
import { updateProfileInfo, inviteClientAdmin, inviteStaff } from "./actions";
import { runLegacyCleanup } from "@/app/admin/actions";
import { BillingSection } from "@/components/BillingSection";
import { freeMonthStatus } from "@/lib/coupons";
import { InviteTeammateButton } from "@/components/InviteTeammateButton";
import { HoursSection } from "@/components/HoursSection";
import { createAdminClient } from "@/lib/supabase/admin";
import { getHourlyRate } from "@/lib/hourlyRate";
import { accountLots, nextExpiring } from "@/lib/hourLots";
import { StatesServicedField } from "@/components/StatesServicedField";
import { ToolsQuestions } from "@/components/ToolsQuestions";
import { COMPANY_STRUCTURES, currentStructure } from "@/lib/companyStructures";
import { normalizeStateName } from "@/lib/usStates";

const CLIENT_ROLE_LABEL: Record<string, string> = {
  client_owner: "Client",
  client_admin: "Admin",
};

const STAFF_ROLE_LABEL: Record<string, string> = {
  dev: "Dev",
  dev_admin: "Technician",
};


export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    invited?: string;
    saved?: string;
    billing?: string;
    billing_error?: string;
    hours?: string;
    hours_error?: string;
    cleanup?: string;
    cleanup_error?: string;
    as?: string;
  }>;
}) {
  const { error, invited, saved, billing, billing_error, hours, hours_error, cleanup, cleanup_error, as: asParam } =
    await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: realProfile } = await supabase
    .from("profiles")
    .select("role, email, name, phone, client_account_id")
    .eq("id", user.id)
    .single();

  const realIsStaff =
    realProfile?.role === "dev" || realProfile?.role === "dev_admin";

  // Staff viewing a client's profile as they see it (?as=<account id>): the
  // account owner's profile, read with the service role, with nothing
  // that can be saved.
  const viewAsId = realIsStaff && /^[0-9a-f-]{36}$/i.test(asParam ?? "") ? asParam! : null;
  const { data: viewAs } = viewAsId
    ? await createAdminClient()
        .from("profiles")
        .select("role, email, name, phone, client_account_id")
        .eq("client_account_id", viewAsId)
        .eq("role", "client_owner")
        .limit(1)
        .maybeSingle()
    : { data: null };
  if (viewAsId && !viewAs) redirect(`/dashboard/clients/${viewAsId}`);
  const isStaff = realIsStaff && !viewAs;
  const sandboxTier = isStaff ? await getSandboxTier() : null;

  // Sandboxes have no real profile or team to show — send sandboxing staff
  // back to /home instead of rendering this page.
  if (sandboxTier) {
    redirect("/home");
  }

  const profile = viewAs ?? realProfile;

  if (isStaff) {
    const { data: staff } = await supabase
      .from("profiles")
      .select("id, role, email, name, first_login_at")
      .in("role", ["dev", "dev_admin"])
      .order("created_at");

    const canInvite = profile?.role === "dev_admin";
    const canManageStaff = profile?.role === "dev";

    return (
      <div className="flex min-h-screen flex-col bg-bg">
        <StaffNav isDev={profile?.role === "dev"} />

        <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
          <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">
            Profile
          </h1>

          <div className="mt-7 flex flex-col gap-6 lg:flex-row lg:gap-8">
            <section className="w-full rounded-xl border border-border bg-surface p-5 lg:w-[340px] lg:shrink-0">
              {saved && (
                <div className="mb-3.5 rounded-lg border border-success/30 bg-success-soft px-3.5 py-2.5 text-sm text-success">
                  Profile saved.
                </div>
              )}
              <form action={updateProfileInfo} className="flex flex-col gap-3">
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-ink-soft">Name</span>
                  <input
                    name="name"
                    defaultValue={profile?.name ?? ""}
                    className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-ink-soft">Email</span>
                  <input
                    value={user.email ?? ""}
                    disabled
                    className="rounded-lg border border-border bg-border-soft px-3 py-2 text-sm text-ink-soft"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-ink-soft">
                    Phone number
                  </span>
                  <input
                    name="phone"
                    type="tel"
                    defaultValue={profile?.phone ?? ""}
                    className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent"
                  />
                </label>
                <button
                  type="submit"
                  className="mt-1 self-start rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white"
                >
                  Save
                </button>
              </form>
            </section>

            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              <h2 className="text-[15px] font-bold text-ink">
                Internal team
              </h2>
              {(staff ?? []).map((member) => {
                const row = (
                  <>
                    <div className="flex-1">
                      <div className="text-[15px] font-bold text-ink">
                        {member.name || "Pending"}
                        {member.id === user.id && (
                          <span className="ml-2 text-xs font-medium text-ink-faint">
                            (you)
                          </span>
                        )}
                      </div>
                      <div className="text-sm text-ink-soft">
                        {STAFF_ROLE_LABEL[member.role] ?? member.role}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-bold font-caption tracking-wide ${
                        member.first_login_at
                          ? "bg-success-soft text-success"
                          : "bg-accent-soft text-accent"
                      }`}
                    >
                      {(member.first_login_at ? "active" : "invited").toUpperCase()}
                    </span>
                    {canManageStaff && (
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="shrink-0 text-ink-faint"
                      >
                        <path d="M9 18l6-6-6-6" />
                      </svg>
                    )}
                  </>
                );

                return canManageStaff ? (
                  <Link
                    key={member.id}
                    href={`/profile/staff/${member.id}`}
                    className="flex items-center gap-4 rounded-xl border border-border bg-surface px-5 py-[18px] hover:border-accent"
                  >
                    {row}
                  </Link>
                ) : (
                  <div
                    key={member.id}
                    className="flex items-center gap-4 rounded-xl border border-border bg-surface px-5 py-[18px]"
                  >
                    {row}
                  </div>
                );
              })}
            </div>

            {canInvite && (
              <div className="flex w-full flex-col gap-5 lg:w-[340px] lg:shrink-0">
                <div className="rounded-xl border border-border bg-surface p-5">
                  <h3 className="mb-3 text-[15px] font-bold text-ink">
                    Invite a colleague
                  </h3>
                  <p className="mb-3.5 text-sm text-ink-soft">
                    They&rsquo;ll get an email to set their password and sign
                    in as a dev_admin.
                  </p>

                  {error && (
                    <div className="mb-3.5 rounded-lg border border-danger/30 bg-danger/5 px-3.5 py-2.5 text-sm text-danger">
                      {error}
                    </div>
                  )}
                  {invited && (
                    <div className="mb-3.5 rounded-lg border border-success/30 bg-success-soft px-3.5 py-2.5 text-sm text-success">
                      Invite sent.
                    </div>
                  )}

                  <form action={inviteStaff} className="flex flex-col gap-3">
                    <input
                      type="email"
                      name="email"
                      required
                      placeholder="colleague@example.com"
                      className="rounded-lg border border-border bg-bg px-3.5 py-2.5 text-sm text-ink outline-none focus:border-accent"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-white"
                    >
                      Send invite
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>

          <form action={signOut} className="mt-9">
            <button
              type="submit"
              className="flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-ink"
            >
              Sign Out
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <path d="M16 17l5-5-5-5" />
                <path d="M21 12H9" />
              </svg>
            </button>
          </form>

          {/* Staff-only maintenance, at the bottom of the profile. */}
          <section className="mt-8 w-full max-w-lg rounded-xl border border-border bg-surface p-5">
            <h2 className="text-[15px] font-bold text-ink">Internal tools</h2>
            <p className="mt-1 text-xs text-ink-faint">Staff-only maintenance actions.</p>
            <h3 className="mt-4 text-sm font-semibold text-ink">Clean up legacy data</h3>
            <p className="mt-1 text-sm text-ink-soft">
              Removes columns and types left over from past schema changes, and deletes any smoke-test accounts. Safe to run any time:
              it only does something if there&rsquo;s actually something left to clean.
            </p>
            {cleanup_error && (
              <div className="mt-3 rounded-lg border border-danger/30 bg-danger/5 px-3.5 py-2.5 text-sm text-danger">{cleanup_error}</div>
            )}
            {cleanup && (
              <div className="mt-3 rounded-lg border border-success/30 bg-success-soft px-3.5 py-2.5 text-sm text-success">{cleanup}</div>
            )}
            <form action={runLegacyCleanup} className="mt-3">
              <button type="submit" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white">
                Run cleanup
              </button>
            </form>
          </section>
        </main>
      </div>
    );
  }

  const db = viewAs ? createAdminClient() : supabase;
  const { data: account } = profile?.client_account_id
    ? await db
        .from("client_accounts")
        .select("name, hours_purchased, comped")
        .eq("id", profile.client_account_id)
        .single()
    : { data: null };

  const { data: teammates } = profile?.client_account_id
    ? await db
        .from("profiles")
        .select("id, role, email, name, first_login_at")
        .eq("client_account_id", profile.client_account_id)
        .order("created_at")
    : { data: null };

  const businessName = account?.name ?? profile?.email ?? user.email ?? "Your business";

  const isOwner = profile?.role === "client_owner";

  // Billing: the account's plan (the owner's setup form), its latest
  // subscription, and the payments made on the account (by the owner).
  const ownerId = (teammates ?? []).find((m) => m.role === "client_owner")?.id ?? user.id;
  // A coupon's free month (ending one that's run out first).
  const freeMonth = await freeMonthStatus(profile?.client_account_id);
  const [{ data: initiation }, { data: subscriptions }, { data: payments }] = await Promise.all([
    db
      .from("setup_initiation")
      .select("engagement_type, company_structure, states_serviced, priority_state, email_provider, esign_platform, esign_other")
      .eq("client_id", ownerId)
      .maybeSingle(),
    profile?.client_account_id
      ? db
          .from("subscriptions")
          .select("*")
          .eq("client_account_id", profile.client_account_id)
          .order("created_at", { ascending: false })
          .limit(1)
      : Promise.resolve({ data: [] }),
    db
      .from("payments")
      .select("id, kind, hours, amount_cents, created_at")
      .eq("client_id", ownerId)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  // Setup hours: purchased (on the account), used (logged by the team for
  // any of its members; read with the service role since members only see
  // their own log rows), and the rate for buying more.
  const memberIds = (teammates ?? []).map((m) => m.id);
  const [{ data: hoursLog }, hourlyRate] = await Promise.all([
    memberIds.length > 0
      ? createAdminClient().from("hours_log").select("hours").in("client_id", memberIds)
      : Promise.resolve({ data: [] as { hours: number }[] }),
    getHourlyRate(),
  ]);
  const onPlan =
    initiation?.engagement_type === "custom" ||
    initiation?.engagement_type === "diy" ||
    (subscriptions ?? []).length > 0 ||
    Boolean(account?.comped) ||
    Boolean(freeMonth.activeUntil);
  const expiring = profile?.client_account_id
    ? nextExpiring(await accountLots(createAdminClient(), profile.client_account_id))
    : null;
  const hoursUsed = (hoursLog ?? []).reduce((sum, h) => sum + Number(h.hours), 0);
  const hourPurchases = (payments ?? []).filter(
    (p) => ["setup", "step", "hours"].includes(p.kind) && Number(p.hours ?? 0) > 0,
  );

  return (
    <main className="flex min-h-screen flex-col bg-bg">
      <TopNav businessName={businessName} viewAs={viewAs ? viewAsId : null} />

      {viewAs && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-accent-soft bg-accent-soft/40 px-4 py-2.5 text-sm font-semibold text-accent sm:px-6 lg:px-12">
          <span>Viewing {businessName}&rsquo;s profile as their account owner sees it. Nothing can be saved here.</span>
          <Link href={`/dashboard/clients/${viewAsId}`} className="shrink-0 underline">
            Back to their client page
          </Link>
        </div>
      )}

      {/* Viewing as a client: every form and button is turned off. */}
      <fieldset disabled={Boolean(viewAs)} className="contents">
      <div className="px-4 pt-6 sm:px-6 sm:pt-9 lg:px-12">
        <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">
          Profile
        </h1>
        <p className="mt-1.5 text-sm text-ink-soft">
          {profile?.email ?? user.email} &middot; {CLIENT_ROLE_LABEL[profile?.role ?? ""]} at{" "}
          {businessName}
        </p>
      </div>

      <div className="flex flex-col gap-6 px-4 pb-10 pt-6 sm:px-6 sm:pt-7 lg:flex-row lg:gap-8 lg:px-12 lg:pb-12">
        <section className="w-full rounded-xl border border-border bg-surface p-5 lg:w-[340px] lg:shrink-0">
          {saved && (
            <div className="mb-3.5 rounded-lg border border-success/30 bg-success-soft px-3.5 py-2.5 text-sm text-success">
              Profile saved.
            </div>
          )}
          <form action={updateProfileInfo} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-ink-soft">Name</span>
              <input
                name="name"
                defaultValue={profile?.name ?? ""}
                className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-ink-soft">Email</span>
              <input
                value={profile?.email ?? user.email ?? ""}
                disabled
                className="rounded-lg border border-border bg-border-soft px-3 py-2 text-sm text-ink-soft"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-ink-soft">
                Phone number
              </span>
              <input
                name="phone"
                type="tel"
                defaultValue={profile?.phone ?? ""}
                className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent"
              />
            </label>
            {/* The business answers from their setup form, once it's filled in. */}
            {initiation && (
              <>
                <hr className="my-1 border-border-soft" />
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-ink-soft">Company structure</span>
                  <select
                    name="company_structure"
                    required
                    defaultValue={currentStructure(initiation.company_structure)}
                    className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent"
                  >
                    <option value="" disabled>
                      Select one
                    </option>
                    {COMPANY_STRUCTURES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <StatesServicedField
                  compact
                  defaultStates={(initiation.states_serviced ?? "")
                    .split(",")
                    .map((s) => normalizeStateName(s.trim()))
                    .filter(Boolean)}
                  defaultPriorityState={normalizeStateName(initiation.priority_state ?? "")}
                />
                <ToolsQuestions
                  compact
                  showTms={false}
                  defaultTms=""
                  defaultEmailProvider={initiation.email_provider ?? ""}
                  defaultEsign={initiation.esign_platform ?? ""}
                  defaultEsignOther={initiation.esign_other ?? ""}
                />
              </>
            )}
            <button
              type="submit"
              className="mt-1 self-start rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Save
            </button>
          </form>
        </section>

        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-bold text-ink">Your team</h2>
              {isOwner && (
                <InviteTeammateButton
                  action={inviteClientAdmin}
                  error={error}
                  invited={Boolean(invited)}
                />
              )}
            </div>
            {(teammates ?? []).map((member) => (
              <Link
                key={member.id}
                href={`/profile/team/${member.id}`}
                className="flex items-center gap-4 rounded-xl border border-border bg-surface px-5 py-[18px] hover:border-accent"
              >
                <div className="flex-1">
                  <div className="text-[15px] font-bold text-ink">
                    {member.name || "Pending"}
                    {member.id === (viewAs ? ownerId : user.id) && (
                      <span className="ml-2 text-xs font-medium text-ink-faint">
                        (you)
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-ink-soft">
                    {CLIENT_ROLE_LABEL[member.role] ?? member.role}
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold font-caption tracking-wide ${
                    member.first_login_at
                      ? "bg-success-soft text-success"
                      : "bg-accent-soft text-accent"
                  }`}
                >
                  {(member.first_login_at ? "active" : "invited").toUpperCase()}
                </span>
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="shrink-0 text-ink-faint"
                >
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </Link>
            ))}

            {(teammates ?? []).length === 0 && (
              <p className="text-sm text-ink-soft">No teammates yet.</p>
            )}
          </div>

          {/* Billing only for accounts on a plan or a subscription. */}
          {onPlan && (
          <BillingSection
            plan={initiation?.engagement_type ?? null}
            subscription={subscriptions?.[0] ?? null}
            complimentary={
              Boolean(account?.comped) ||
              ((initiation?.engagement_type === "diy" ||
                initiation?.engagement_type === "custom") &&
                (subscriptions ?? []).length === 0 &&
                !freeMonth.activeUntil)
            }
            demo={Boolean(account?.comped)}
            freeMonth={account?.comped ? undefined : freeMonth}
            payments={(payments ?? []).slice(0, 8)}
            isOwner={isOwner}
            notice={
              billing === "canceled"
                ? "Your subscription is cancelled."
                : billing === "resumed"
                  ? "Your subscription will continue."
                  : undefined
            }
            error={billing_error}
          />
          )}
          <HoursSection
            expiring={expiring}
            purchased={Number(account?.hours_purchased ?? 0)}
            used={hoursUsed}
            purchases={hourPurchases}
            hourlyRate={hourlyRate}
            isOwner={isOwner}
            notice={
              hours === "purchased"
                ? "Thanks! Your hours will show here as soon as the payment goes through."
                : undefined
            }
            error={hours_error}
          />
        </div>
      </div>

      <div className="px-4 pb-10 sm:px-6 lg:px-12 lg:pb-12">
        <form action={signOut}>
          <button
            type="submit"
            className="flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-semibold text-ink"
          >
            Sign Out
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
          </button>
        </form>
      </div>
      </fieldset>
    </main>
  );
}
