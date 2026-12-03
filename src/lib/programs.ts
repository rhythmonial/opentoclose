// Early-access sign-ups: the Alumni Program (past members only) and the
// consultant setup tool. Each adds the person to Contacts with the
// program as a source.
export const PROGRAMS = {
  alumni: {
    path: "/alumni",
    source: "Alumni early access",
    notifySubject: "New Alumni Program sign-up",
  },
  consultant: {
    path: "/consultants",
    source: "Consultant early access",
    notifySubject: "New consultant early access registration",
  },
} as const;
export type ProgramKey = keyof typeof PROGRAMS;

export const ALUMNI_PLANS = [
  { value: "monthly", label: "$19 / month" },
  { value: "yearly", label: "$199 / year" },
] as const;

export const SETUPS_PER_MONTH = ["1-2", "3-5", "6-10", "More than 10"] as const;
