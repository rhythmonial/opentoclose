// Where a contact stands with Josie. Stages move up on their own (a click
// or a second opened campaign makes a lead; a paid audit makes a client)
// and can be set by hand. Archived is only set by hand, never changes on
// its own, and campaigns leave it out unless it's picked.
export const CONTACT_STAGES = [
  { key: "subscriber", label: "Subscriber", plural: "Subscribers" },
  { key: "lead", label: "Lead", plural: "Leads" },
  { key: "client", label: "Client", plural: "Clients" },
  { key: "past_client", label: "Past client", plural: "Past clients" },
  { key: "archived", label: "Archived", plural: "Archived" },
] as const;
export type ContactStage = (typeof CONTACT_STAGES)[number]["key"];

export const isStage = (s: unknown): s is ContactStage => CONTACT_STAGES.some((x) => x.key === s);
export const stageLabel = (s: string) => CONTACT_STAGES.find((x) => x.key === s)?.label ?? "Subscriber";

export const STAGE_STYLE: Record<string, string> = {
  subscriber: "bg-bg text-ink-soft border-border",
  lead: "bg-gold/15 text-navy border-gold/40",
  client: "bg-success-soft text-success border-success/30",
  past_client: "bg-accent-soft text-accent border-accent/30",
  archived: "bg-bg text-ink-faint border-border-soft",
};
