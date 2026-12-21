export const RESOURCE_CATEGORIES = [
  { value: "training", label: "Training" },
  { value: "replay", label: "Replays" },
  { value: "faq", label: "FAQs" },
  // Personal videos for one client; only that client sees them.
  { value: "custom", label: "Custom" },
] as const;

export type ResourceCategory = (typeof RESOURCE_CATEGORIES)[number]["value"];
