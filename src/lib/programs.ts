// Early-access sign-ups: the Alumni Program (past members only) and the
// waiting list for the consultant setup tool. Each adds the person to
// Contacts with its tag.
export const PROGRAMS = {
  alumni: {
    path: "/alumni",
    tag: "alumni-early-access",
    notifySubject: "New Alumni Program sign-up",
  },
  consultant: {
    path: "/consultants",
    tag: "consultant-waitlist",
    notifySubject: "New consultant waiting list sign-up",
  },
} as const;
export type ProgramKey = keyof typeof PROGRAMS;

export const ALUMNI_PLANS = [
  { value: "monthly", label: "$19 / month" },
  { value: "yearly", label: "$199 / year" },
] as const;

export const SETUPS_PER_MONTH = ["1-2", "3-5", "6-10", "More than 10"] as const;
