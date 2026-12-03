import type { Metadata } from "next";
import { ProgramSignupPage, SIGNUP_INPUT } from "@/components/ProgramSignupPage";
import { ALUMNI_PLANS } from "@/lib/programs";

export const metadata: Metadata = {
  title: "OTC Alumni Program | OTC Setup with Josie",
  description: "Early access to the rebuilt membership resources, for past members.",
  robots: { index: false },
};

// Past members register for early access to the Alumni Program. Nobody is
// charged yet; they pick the plan they'd like for when it launches.
export default async function AlumniPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const { done, error } = await searchParams;
  return (
    <ProgramSignupPage
      program="alumni"
      eyebrow="For Past Members"
      title="The OTC Alumni Program"
      intro="I'm rebuilding the membership resources, and past members get first access. Register below and I'll let you know as soon as it opens."
      points={[
        "All of the membership resources, rebuilt and updated",
        "Available only to past members",
        "$19 a month or $199 a year",
        "Nothing is charged today. You'll get an email when it launches.",
      ]}
      fields={
        <>
          <fieldset className="flex flex-col gap-2 sm:col-span-2">
            <legend className="mb-1.5 text-sm font-medium text-ink">Which plan would you like?</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ALUMNI_PLANS.map((p, i) => (
                <label
                  key={p.value}
                  className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink has-[:checked]:border-accent has-[:checked]:bg-accent-soft/40"
                >
                  <input type="radio" name="plan" value={p.value} required defaultChecked={i === 0} />
                  {p.label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-sm font-medium text-ink">
              What would you most like to see in the Alumni Program?{" "}
              <span className="font-normal text-ink-faint">(optional)</span>
            </span>
            <textarea name="notes" rows={3} maxLength={2000} className={SIGNUP_INPUT} />
          </label>
        </>
      }
      button="Register for Early Access"
      done={done === "1"}
      doneText="Thanks for registering. I'll email you as soon as the Alumni Program opens."
      error={error}
    />
  );
}
