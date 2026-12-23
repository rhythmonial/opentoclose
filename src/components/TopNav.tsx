import { BrandMark } from "@/components/BrandMark";
import Link from "next/link";
import { stopSandbox, resetSandbox } from "@/app/dashboard/sandbox-actions";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import type { SandboxTier } from "@/lib/devSandbox";

export function TopNav({
  businessName,
  active,
  sandboxTier,
  viewAs,
}: {
  businessName: string;
  active?: "dashboard" | "setup" | "resources";
  sandboxTier?: SandboxTier | null;
  // Staff viewing as a client (their account id): Setup and Profile stay
  // on that client.
  viewAs?: string | null;
}) {
  const asQuery = viewAs ? `?as=${viewAs}` : "";
  const linkClass = (key: "dashboard" | "setup" | "resources") =>
    `text-xs sm:text-sm ${
      active === key ? "font-semibold text-ink" : "font-medium text-ink-soft"
    }`;

  return (
    <div className="flex h-[64px] shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-4 sm:h-[76px] sm:px-6 lg:px-12">
      <Link href="/home" className="flex min-w-0 items-center gap-2 sm:gap-3">
        <BrandMark className="h-[30px] w-[30px] shrink-0 sm:h-[34px] sm:w-[34px]" />
        <span className="truncate font-display text-sm font-bold text-ink sm:text-[17px]">
          <span className="hidden sm:inline">OTC Setup with Josie</span>
          <span className="sm:hidden">OTC Setup</span>
        </span>
      </Link>

      <div className="flex shrink-0 items-center gap-3 sm:gap-7">
        {viewAs ? (
          <span title="The dashboard can't be viewed as a client yet" className={`${linkClass("dashboard")} cursor-not-allowed opacity-50`}>
            Dashboard
          </span>
        ) : (
          <Link href="/home" className={linkClass("dashboard")}>
            Dashboard
          </Link>
        )}
        <Link href={`/portal${asQuery}`} className={linkClass("setup")}>
          Setup
        </Link>
        {/* The Resource Center is hidden for now (its page sends clients to
            their dashboard); put its link back here to show it again. */}
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-4">
        <span className="hidden max-w-[140px] truncate text-sm text-ink-soft md:inline">
          {businessName}
        </span>
        <Link
          href="/support"
          aria-label="Support"
          title="Support"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border text-ink-soft sm:h-9 sm:w-9"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" />
            <path d="M12 17h.01" />
          </svg>
        </Link>
        <Link
          href={`/profile${asQuery}`}
          aria-label="Profile"
          title="Profile"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border text-ink-soft sm:h-9 sm:w-9"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        </Link>
        {sandboxTier && (
          <form action={resetSandbox}>
            <input type="hidden" name="tier" value={sandboxTier} />
            <ConfirmSubmitButton
              confirmMessage="Clear all completions in this sandbox and start fresh?"
              title="Reset sandbox"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-success/40 bg-success-soft text-success sm:h-9 sm:w-9"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </ConfirmSubmitButton>
          </form>
        )}
        {sandboxTier && (
          <form action={stopSandbox}>
            <button
              type="submit"
              aria-label="Exit sandbox, return to dev dashboard"
              title="Exit sandbox, return to dev dashboard"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-danger/40 bg-danger/10 text-danger sm:h-9 sm:w-9"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
