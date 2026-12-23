import type { Tables } from "@/lib/supabase/types";
import { formatPhone } from "@/lib/phone";

type Initiation = Tables<"setup_initiation">;

const PLAN_LABEL: Record<string, string> = {
  custom: "Setup",
  diy: "Monthly access",
  free: "Free (not paid yet)",
};

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="font-caption text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
        {label}
      </dt>
      <dd className="mt-0.5 break-words text-sm text-ink">
        {value === null || value === undefined || value === "" ? (
          <span className="text-ink-faint">&mdash;</span>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

function contact(
  first: string | null,
  last: string | null,
  cell: string | null,
  email: string | null,
) {
  const name = [first, last].filter(Boolean).join(" ");
  if (!name && !cell && !email) return null;
  return (
    <>
      <div className="font-semibold">{name || "—"}</div>
      {cell && (
        <div className="text-ink-soft">
          {formatPhone(cell).length === 12 ? formatPhone(cell) : cell}
        </div>
      )}
      {email && (
        <a href={`mailto:${email}`} className="text-accent">
          {email}
        </a>
      )}
    </>
  );
}

export function InitiationSummary({
  initiation,
  otcPassword,
  existingForm,
  plan,
  planLabel,
}: {
  initiation: Initiation | null;
  otcPassword: string | null;
  // Existing setups: their Setup Initiation form (light green once they've
  // sent it, light red until then) in place of "Not submitted yet".
  existingForm?: { href: string; sentAt: string | null; detail: string };
  // The setup type, audit and pricing settings, at the top, and the plan's
  // name in the heading row.
  plan?: React.ReactNode;
  planLabel?: string;
}) {
  return (
    <details className="mt-5 rounded-xl border border-border bg-surface">
      <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2 px-5 py-3.5">
        <span className="text-[15px] font-bold text-ink">Setup details</span>
        <span className="flex items-center gap-3">
        {planLabel && <span className="text-xs text-ink-faint">{planLabel}</span>}
        {existingForm ? (
          <a
            href={existingForm.href}
            target="_blank"
            rel="noopener noreferrer"
            title={existingForm.detail}
            className={`self-center rounded-lg border px-3 py-1 text-xs font-semibold ${
              existingForm.sentAt
                ? "border-success/30 bg-success-soft text-success hover:border-success"
                : "border-danger/30 bg-danger/10 text-danger hover:border-danger"
            }`}
          >
            Preview Form
          </a>
        ) : (
        <span className="text-xs text-ink-faint">
          {initiation
            ? `Last updated ${new Date(initiation.updated_at).toLocaleDateString(
                "en-US",
                { month: "short", day: "numeric", year: "numeric" },
              )}`
            : "Not submitted yet"}
        </span>
        )}
        </span>
      </summary>
      {plan && <div className="border-t border-border-soft">{plan}</div>}

      {initiation ? (
        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 border-t border-border-soft px-5 py-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Business / team" value={initiation.business_name} />
          <Field label="Company structure" value={initiation.company_structure} />
          <Field
            label="Plan"
            value={PLAN_LABEL[initiation.engagement_type] ?? initiation.engagement_type}
          />
          <Field
            label="Decision maker"
            value={contact(
              initiation.first_name,
              initiation.last_name,
              initiation.cell_phone,
              initiation.email,
            )}
          />
          <Field
            label="States serviced"
            value={
              initiation.states_serviced && (
                <>
                  {initiation.states_serviced}
                  {initiation.priority_state && (
                    <div className="text-ink-soft">
                      Starting with {initiation.priority_state}
                    </div>
                  )}
                </>
              )
            }
          />
          {/* No longer asked; still shown for clients who answered earlier. */}
          {initiation.transactions_under_contract !== null && (
            <Field label="Under contract" value={initiation.transactions_under_contract} />
          )}
          {initiation.transactions_per_month !== null && (
            <Field label="Closed this month" value={initiation.transactions_per_month} />
          )}
          {initiation.tc_count !== null && (
            <Field label="TCs on team" value={initiation.tc_count} />
          )}
          <Field
            label="E-sign platform"
            value={
              initiation.esign_platform === "Other"
                ? `Other: ${initiation.esign_other ?? ""}`
                : initiation.esign_platform
            }
          />
          <Field label="Transaction management" value={initiation.tms} />
          <Field label="Email provider" value={initiation.email_provider} />
          {(initiation.otc_username || otcPassword) && (
            <Field
              label="OTC login"
              value={
                <>
                  <div>{initiation.otc_username ?? "—"}</div>
                  {otcPassword && (
                    <details className="text-ink-soft">
                      <summary className="cursor-pointer text-accent">
                        Show password
                      </summary>
                      <span className="font-mono text-ink">{otcPassword}</span>
                    </details>
                  )}
                </>
              }
            />
          )}
          {(initiation.tools_used.length > 0 || initiation.tools_other) && (
            <Field
              label="Tools (earlier form)"
              value={[...initiation.tools_used, initiation.tools_other]
                .filter(Boolean)
                .join(", ")}
            />
          )}
        </dl>
      ) : existingForm ? null : (
        <p className="border-t border-border-soft px-5 py-4 text-sm text-ink-soft">
          This client hasn&rsquo;t filled out the Setup Initiation form yet.
        </p>
      )}
    </details>
  );
}
