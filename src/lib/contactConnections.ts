// Who a contact is connected to: their team (same email domain, except
// free email providers and big brokerages, or added by hand; one removed
// by hand stays off) and other contacts with the same name (maybe the same
// person, to merge).

type ContactLike = { id: string; email: string; first_name: string | null; last_name: string | null };
export type ContactLink = { a: string; b: string; kind: string };

const FREE_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "rocketmail.com", "hotmail.com", "outlook.com",
  "live.com", "live.ca", "msn.com", "aol.com", "icloud.com", "me.com", "mac.com", "comcast.net",
  "att.net", "sbcglobal.net", "verizon.net", "bellsouth.net", "cox.net", "charter.net", "netzero.net",
  "proton.me", "protonmail.com", "gmx.com", "mail.com", "zoho.com", "yandex.com",
  // Brokerages: agents there share a domain but aren't one team.
  "exprealty.com", "exprealty.net", "kw.com", "kwrealty.com", "corcorangroup.com", "compass.com",
  "coldwellbanker.com", "cbrealty.com", "cbexchange.com", "remax.net", "remax.com", "century21.com",
  "c21.com", "bhhs.com", "bhhsnv.com", "sothebysrealty.com", "summitsothebysrealty.com", "redfin.com",
  "onereal.com", "therealbrokerage.com", "fathomrealty.com", "homesmart.com", "lpt.com", "lptrealty.com",
  "epique.com", "unitedrealestate.com", "realtyonegroup.com", "era.com", "betterhomesandgardens.com",
  "bhgre.com", "howardhanna.com", "longandfoster.com", "weichert.com", "samsonproperties.net",
]);

export const emailDomain = (email: string) => email.split("@")[1]?.trim().toLowerCase() ?? "";
export const isTeamDomain = (domain: string) => Boolean(domain) && !FREE_DOMAINS.has(domain);
const personKey = (c: ContactLike) =>
  [c.first_name, c.last_name].map((v) => (v ?? "").trim().toLowerCase().replace(/\s+/g, " ")).join("|");

export function connectionsFor<T extends ContactLike>(contact: T, all: T[], links: ContactLink[]) {
  const key = personKey(contact);
  const hasName = Boolean(contact.first_name?.trim() && contact.last_name?.trim());
  // Set by hand: id -> "team" (added) or "none" (removed from the team).
  const linked = new Map<string, string>();
  for (const l of links) {
    if (l.a === contact.id) linked.set(l.b, l.kind);
    else if (l.b === contact.id) linked.set(l.a, l.kind);
  }
  const domain = emailDomain(contact.email);
  const team = isTeamDomain(domain);
  const sameTeam: T[] = [];
  // Other contacts with the same name: maybe the same person (to merge).
  const samePerson: T[] = [];
  for (const c of all) {
    if (c.id === contact.id) continue;
    const kind = linked.get(c.id);
    if (kind === "none") continue;
    if (kind === "team" || (team && emailDomain(c.email) === domain)) sameTeam.push(c);
    else if (hasName && personKey(c) === key) samePerson.push(c);
  }
  return { samePerson, sameTeam, linked, domain: team ? domain : null };
}

// "a, b,, c" -> ["a", "b", "c"] (no repeats).
export const listFrom = (text: string, max = 30) =>
  [...new Set(text.split(",").map((v) => v.trim().replace(/\s+/g, " ")).filter(Boolean))].slice(0, max);
