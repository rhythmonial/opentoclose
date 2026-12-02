import Link from "next/link";

// Contacts | Campaigns, at the top of both.
export function ContactsTabs({ active }: { active: "contacts" | "campaigns" }) {
  const tab = (key: "contacts" | "campaigns", href: string, label: string) => (
    <Link
      href={href}
      className={`border-b-2 px-1 pb-2 text-sm font-semibold ${
        active === key ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );
  return (
    <nav className="mt-4 flex gap-6 border-b border-border">
      {tab("contacts", "/dashboard/contacts", "Contacts")}
      {tab("campaigns", "/dashboard/contacts/campaigns", "Campaigns")}
    </nav>
  );
}
