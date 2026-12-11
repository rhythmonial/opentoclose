// How a campaign went for one contact, for the Delivery and Activity
// columns on Contacts and the card's campaign details.

export type ContactSend = {
  contact_id: string | null;
  campaign_id: string;
  status: string;
  sent_at: string | null;
  opened_at: string | null;
  clicked_at: string | null;
  open_count: number;
  click_count: number;
};
export type CampaignInfo = { id: string; name: string; started_at: string | null };

export type Delivery = "unsubscribed" | "bounced" | "opened" | "unopened" | "none";

export const DELIVERY: Record<Delivery, { label: string }> = {
  unsubscribed: { label: "Unsubscribed" },
  bounced: { label: "Bounced" },
  opened: { label: "Delivered and opened" },
  unopened: { label: "Not opened" },
  none: { label: "Not sent" },
};
export const DELIVERY_FILTERS: Delivery[] = ["opened", "unopened", "bounced", "unsubscribed", "none"];

const SENT = ["sent", "delivered", "bounced", "complained"];

export function deliveryOf(
  contact: { unsubscribed_at: string | null; complained_at: string | null },
  send: ContactSend | undefined,
): Delivery {
  if (!send || !SENT.includes(send.status)) return "none";
  if (contact.unsubscribed_at || contact.complained_at || send.status === "complained") return "unsubscribed";
  if (send.status === "bounced") return "bounced";
  return send.opened_at ? "opened" : "unopened";
}

export const ACTIVITY_FILTERS = [
  { key: "clicked", label: "Clicked" },
  { key: "opened", label: "Opened, no clicks" },
  { key: "none", label: "No opens" },
] as const;

export function activityOf(send: ContactSend | undefined) {
  if (!send || !SENT.includes(send.status)) return "";
  if (send.click_count > 0) return "clicked";
  if (send.open_count > 0) return "opened";
  return "none";
}
