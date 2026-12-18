"use client";

const inputClass =
  "rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-accent";

// Your OTC Setup: what the Setup is and the Open to Close login our team
// builds it with.
export function PlanChoice({
  defaultOtcUsername,
  otcPasswordSaved,
  setupPrice,
}: {
  defaultOtcUsername: string;
  otcPasswordSaved: boolean;
  // What the setup costs them (founding members pay less).
  setupPrice?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5 sm:col-span-2">
      <div className="mx-auto w-full max-w-md rounded-lg border border-accent bg-accent-soft px-4 py-3 text-center">
        <div className="text-sm font-semibold text-ink">OTC Setup</div>
        {setupPrice && (
          <div className="mt-0.5 text-xs font-semibold text-accent">
            {setupPrice} one-time &middot; founding member pricing
          </div>
        )}
      </div>
      <p className="mt-1 text-center text-sm text-ink-soft">
        The Setup is a 10-hour bundle which covers both your 1-on-1 Zoom sessions and behind-the-scenes implementation work. Unlike flat-fee services, our approach is transparent and flexible — you’re only billed for actual hours worked. We believe this is the fairest way to deliver a setup that’s truly customized to your business, without overcharging for unused hours or vague deliverables.
      </p>
      <p className="text-center text-xs text-ink-faint">
        The Setup includes monthly access ($111/month), which renews automatically
        until you cancel it from your profile.
      </p>

      <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink">OTC Username</span>
            <input
              name="otc_username"
              required
              autoComplete="off"
              defaultValue={defaultOtcUsername}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink">OTC Password</span>
            <input
              name="otc_password"
              type="password"
              required={!otcPasswordSaved}
              autoComplete="new-password"
              className={inputClass}
            />
            {otcPasswordSaved && (
              <span className="text-xs text-ink-soft">
                Saved. Leave blank to keep it.
              </span>
            )}
          </label>
          <span className="text-center text-xs text-ink-soft sm:col-span-2">
            Your Open to Close login lets our team sign in and build your
            setup. Only our team can see it.
          </span>
      </div>
    </div>
  );
}
