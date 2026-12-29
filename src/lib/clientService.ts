// Shared pieces of the Clients tab.

export type IntakeField = {
  id: string;
  label: string;
  help?: string;
  type: "short" | "long" | "select" | "checkbox" | "date";
  required: boolean;
  options?: string[];
};

export const FIELD_TYPES: { value: IntakeField["type"]; label: string }[] = [
  { value: "short", label: "Short answer" },
  { value: "long", label: "Paragraph" },
  { value: "select", label: "Dropdown" },
  { value: "checkbox", label: "Checkbox" },
  { value: "date", label: "Date" },
];

export function parseFields(raw: unknown): IntakeField[] {
  return Array.isArray(raw) ? (raw as IntakeField[]).filter((f) => f && typeof f.id === "string" && typeof f.label === "string") : [];
}

// What wrapping up a client involves, in order.
export const OFFBOARDING_STEPS = [
  { key: "hours_report", label: "Send their final hours summary" },
  { key: "handoff", label: "Hand off their setup notes and logins" },
  { key: "feedback", label: "Ask for feedback or a testimonial" },
  { key: "access", label: "Remove our access to their OTC account" },
  { key: "subscription", label: "Confirm their monthly access is settled" },
  { key: "farewell", label: "Send the thank-you email" },
] as const;

export const COMM_CHANNELS: Record<string, string> = {
  email: "Email",
  call: "Call",
  meeting: "Meeting",
  text: "Text",
  note: "Note",
};

export const DELIVERABLE_STATUS: Record<string, { label: string; style: string }> = {
  not_started: { label: "Not started", style: "bg-bg text-ink-soft border-border" },
  in_progress: { label: "In progress", style: "bg-gold/15 text-navy border-gold/40" },
  delivered: { label: "Delivered", style: "bg-accent-soft text-accent border-accent/30" },
  approved: { label: "Approved", style: "bg-success-soft text-success border-success/30" },
};
