import Link from "next/link";

// Contacts | Leads | Clients | Campaigns, at the top of each.
type Key = "contacts" | "leads" | "clients" | "campaigns";

export function ContactsTabs({ active, newLeads = 0 }: { active: Key; newLeads?: number }) {
  const tab = (key: Key, href: string, label: string, badge = 0) => (
    <Link
      href={href}
      className={`border-b-2 px-1 pb-2 text-sm font-semibold ${
        active === key ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
      }`}
    >
      {label}
      {badge > 0 && (
        <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-white">{badge}</span>
      )}
    </Link>
  );
  return (
    <nav className="mt-4 flex gap-6 border-b border-border">
      {tab("contacts", "/dashboard/contacts", "Contacts")}
      {tab("leads", "/dashboard/contacts/leads", "Leads", newLeads)}
      {tab("clients", "/dashboard/clients", "Clients")}
      {tab("campaigns", "/dashboard/contacts/campaigns", "Campaigns")}
    </nav>
  );
}
