// Document library: shared constants. (Kept out of the "use server" file.)
export const LIBRARY_CATEGORIES = [
  "Listing",
  "Buyer",
  "Addendum",
  "Disclosure",
  "Other",
] as const;

export const cleanState = (v: string) => v.trim().toUpperCase().slice(0, 2);
