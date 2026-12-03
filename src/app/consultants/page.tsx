import type { Metadata } from "next";
import { ProgramSignupPage, SIGNUP_INPUT } from "@/components/ProgramSignupPage";
import { SETUPS_PER_MONTH } from "@/lib/programs";

export const metadata: Metadata = {
  title: "OTC Consultant Early Access | OTC Setup with Josie",
  description: "Register for early access to the OTC setup tool for consultants.",
  robots: { index: false },
};

// OTC consultants register for early access to the setup tool.
export default async function ConsultantsPage({
  searchParams,
}: {
  searchParams: Promise<{ done?: string; error?: string }>;
}) {
  const { done, error } = await searchParams;
  return (
    <ProgramSignupPage
      program="consultant"
      eyebrow="For OTC Consultants"
      title="Set Up Open to Close Faster"
      intro="We're great alone, but even better together. I'm building a tool that helps me through setups, and I'd like to share it with you. Register below and I'll let you know as soon as it launches."
      points={[
        "Your first setup with the tool is free, in exchange for your honest feedback",
        "Your second setup is half off",
        "After that, it's $299 per setup",
        "Nothing is charged today. You'll get an email when it launches.",
      ]}
      fields={
        <>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-sm font-medium text-ink">
              About how many OTC setups do you do a month?{" "}
              <span className="font-normal text-ink-faint">(optional)</span>
            </span>
            <select name="setups_per_month" defaultValue="" className={SIGNUP_INPUT}>
              <option value="">Choose one</option>
              {SETUPS_PER_MONTH.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-sm font-medium text-ink">
              What slows your setups down most? <span className="font-normal text-ink-faint">(optional)</span>
            </span>
            <textarea name="notes" rows={3} maxLength={2000} className={SIGNUP_INPUT} />
          </label>
        </>
      }
      button="Register for Early Access"
      done={done === "1"}
      doneText="Thanks for registering. I'll email you as soon as the tool launches."
      error={error}
    />
  );
}
