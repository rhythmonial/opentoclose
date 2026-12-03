// Who a contact is connected to: the same person under another email
// (same first and last name, or linked by hand) and their team (others
// with the same email domain, except free email providers).

type ContactLike = { id: string; email: string; first_name: string | null; last_name: string | null };
export type ContactLink = { a: string; b: string };

const FREE_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "rocketmail.com", "hotmail.com", "outlook.com",
  "live.com", "live.ca", "msn.com", "aol.com", "icloud.com", "me.com", "mac.com", "comcast.net",
  "att.net", "sbcglobal.net", "verizon.net", "bellsouth.net", "cox.net", "charter.net", "netzero.net",
  "proton.me", "protonmail.com", "gmx.com", "mail.com", "zoho.com", "yandex.com",
]);

export const emailDomain = (email: string) => email.split("@")[1]?.trim().toLowerCase() ?? "";
export const isTeamDomain = (domain: string) => Boolean(domain) && !FREE_DOMAINS.has(domain);
const personKey = (c: ContactLike) =>
  [c.first_name, c.last_name].map((v) => (v ?? "").trim().toLowerCase().replace(/\s+/g, " ")).join("|");

export function connectionsFor<T extends ContactLike>(contact: T, all: T[], links: ContactLink[]) {
  const key = personKey(contact);
  const hasName = key !== "|" && Boolean(contact.first_name?.trim() && contact.last_name?.trim());
  const linkedIds = new Set(
    links.flatMap((l) => (l.a === contact.id ? [l.b] : l.b === contact.id ? [l.a] : [])),
  );
  const domain = emailDomain(contact.email);
  const team = isTeamDomain(domain);
  const samePerson: T[] = [];
  const sameTeam: T[] = [];
  for (const c of all) {
    if (c.id === contact.id) continue;
    if (linkedIds.has(c.id) || (hasName && personKey(c) === key)) samePerson.push(c);
    else if (team && emailDomain(c.email) === domain) sameTeam.push(c);
  }
  return { samePerson, sameTeam, linkedIds, domain: team ? domain : null };
}

// "a, b,, c" -> ["a", "b", "c"] (no repeats).
export const listFrom = (text: string, max = 30) =>
  [...new Set(text.split(",").map((v) => v.trim().replace(/\s+/g, " ")).filter(Boolean))].slice(0, max);
