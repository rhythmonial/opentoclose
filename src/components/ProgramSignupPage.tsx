import type { ReactNode } from "react";
import { MarketingFooter } from "@/components/MarketingFooter";
import { AuditLogo } from "@/app/audit/AuditLogo";
import { submitProgramSignup } from "@/lib/programSignups";
import type { ProgramKey } from "@/lib/programs";

export const SIGNUP_INPUT =
  "w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-accent";

// An early-access page: a navy header with the pitch, then the sign-up
// form (name, email, phone, company, plus the program's own fields), or
// the thank-you once they've signed up.
export function ProgramSignupPage({
  program,
  eyebrow,
  title,
  intro,
  points,
  fields,
  button,
  done,
  doneText,
  error,
}: {
  program: ProgramKey;
  eyebrow: string;
  title: string;
  intro: string;
  points: string[];
  fields: ReactNode;
  button: string;
  done: boolean;
  doneText: string;
  error?: string;
}) {
  return (
    <main className="flex flex-1 flex-col bg-bg">
      <section className="bg-navy text-white">
        <div className="mx-auto max-w-3xl px-5 py-12 text-center sm:px-6">
          <AuditLogo onDark className="mb-6" />
          <div className="font-caption text-xs font-semibold uppercase tracking-wide text-gold">{eyebrow}</div>
          <h1 className="mt-3 font-display text-3xl font-bold sm:text-4xl">{title}</h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-white/80 sm:text-base">{intro}</p>
          <ul className="mx-auto mt-6 flex max-w-xl flex-col gap-2 rounded-xl bg-surface p-5 text-left text-sm text-navy shadow-sm">
            {points.map((p) => (
              <li key={p} className="flex gap-2">
                <span aria-hidden className="text-gold">
                  &#10003;
                </span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        {done ? (
          <div className="rounded-xl border border-success/30 bg-success-soft p-6 text-center">
            <h2 className="font-display text-2xl font-bold text-success">You&rsquo;re on the list!</h2>
            <p className="mt-2 text-sm text-ink-soft">{doneText}</p>
          </div>
        ) : (
          <>
            {error && (
              <div className="mb-5 rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
                {error}
              </div>
            )}
            <form action={submitProgramSignup} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <input type="hidden" name="program" value={program} />
              <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-ink">Name</span>
                <input name="name" required maxLength={120} autoComplete="name" className={SIGNUP_INPUT} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-ink">Email</span>
                <input name="email" type="email" required maxLength={200} autoComplete="email" className={SIGNUP_INPUT} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-ink">
                  Phone <span className="font-normal text-ink-faint">(optional)</span>
                </span>
                <input name="phone" type="tel" maxLength={40} autoComplete="tel" className={SIGNUP_INPUT} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-ink">
                  Team or Company <span className="font-normal text-ink-faint">(optional)</span>
                </span>
                <input name="company" maxLength={200} autoComplete="organization" className={SIGNUP_INPUT} />
              </label>
              {fields}
              <div className="mt-2 flex justify-center sm:col-span-2">
                <button
                  type="submit"
                  className="w-full rounded-lg bg-accent px-8 py-3 text-sm font-semibold text-white sm:w-auto"
                >
                  {button}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
      <MarketingFooter />
    </main>
  );
}
