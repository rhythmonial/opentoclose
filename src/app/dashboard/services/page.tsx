import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireStaffPage } from "@/lib/staff";
import { InvitesSection } from "./InvitesSection";
import { createService, deleteService, moveService, saveService, setServiceActive } from "./actions";

export const metadata: Metadata = { title: "Services | OTC Setup with Josie" };

const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";
const LABEL = "flex flex-col gap-1 text-xs font-semibold text-ink-soft";
const BTN = "rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white";
const SMALL = "rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-ink-soft hover:text-ink disabled:opacity-40";
const BILLING: Record<string, string> = { one_time: "One time", monthly: "Per month", hourly: "Per hour", yearly: "Per year" };
const SUFFIX: Record<string, string> = { one_time: "", monthly: "/mo", hourly: "/hr", yearly: "/yr" };

const price = (cents: number | null, billing: string) =>
  cents === null
    ? "No set price"
    : `${(cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0 })}${SUFFIX[billing] ?? ""}`;

type Service = { id: string; name: string; description: string; price_cents: number | null; billing: string; hours: number | null };

function ServiceFields({ s }: { s?: Service }) {
  return (
    <div className="grid gap-3 sm:grid-cols-4">
      <label className={`${LABEL} sm:col-span-2`}>
        Name
        <input name="name" required defaultValue={s?.name} className={INPUT} />
      </label>
      <label className={LABEL}>
        Price ($)
        <input name="price" inputMode="decimal" defaultValue={s?.price_cents != null ? String(s.price_cents / 100) : ""} placeholder="Blank for none" className={INPUT} />
      </label>
      <label className={LABEL}>
        Billed
        <select name="billing" defaultValue={s?.billing ?? "one_time"} className={INPUT}>
          {Object.entries(BILLING).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <label className={`${LABEL} sm:col-span-3`}>
        Description
        <textarea name="description" rows={2} defaultValue={s?.description} className={INPUT} />
      </label>
      <label className={LABEL}>
        Hours included
        <input name="hours" inputMode="decimal" defaultValue={s?.hours ?? ""} placeholder="None" className={INPUT} />
      </label>
    </div>
  );
}

// Finance > Services: everything offered, with its price, to edit, reorder,
// hide or add to. It's a list to keep; checkout prices live in Stripe.
export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ invites?: string }> }) {
  const sp = await searchParams;
  await requireStaffPage(true);
  const supabase = await createClient();
  const { data } = await supabase.from("services").select("*").order("sort_order").order("created_at");
  const services = data ?? [];

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-7 sm:px-6 sm:py-9">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">Services</h1>
      <p className="mt-1 text-sm text-ink-soft">
        What you offer and what it costs. Editing a price here doesn&rsquo;t change checkout or Stripe.
      </p>

      <details className="mt-5 rounded-xl border border-border bg-surface p-4">
        <summary className="cursor-pointer text-sm font-bold text-ink">+ New service</summary>
        <form action={createService} className="mt-3">
          <ServiceFields />
          <button type="submit" className={`${BTN} mt-3`}>
            Add service
          </button>
        </form>
      </details>

      <ul className="mt-5 flex flex-col gap-3">
        {services.map((s, n) => (
          <li key={s.id} className={`rounded-xl border border-border bg-surface ${s.active ? "" : "opacity-60"}`}>
            <details>
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="font-semibold text-ink">{s.name}</span>
                  {!s.active && (
                    <span className="ml-2 rounded-full bg-border-soft px-2 py-0.5 text-[11px] font-semibold text-ink-soft">Hidden</span>
                  )}
                  {s.description && <span className="block text-xs text-ink-soft">{s.description}</span>}
                </span>
                {s.hours != null && <span className="text-xs text-ink-soft">{s.hours} hrs included</span>}
                <span className="text-sm font-bold text-ink">{price(s.price_cents, s.billing)}</span>
              </summary>
              <div className="border-t border-border-soft px-4 py-3">
                <form action={saveService}>
                  <input type="hidden" name="id" value={s.id} />
                  <ServiceFields s={s} />
                  <button type="submit" className={`${BTN} mt-3`}>
                    Save
                  </button>
                </form>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <form action={moveService}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="dir" value="up" />
                    <button type="submit" disabled={n === 0} className={SMALL}>
                      Move up
                    </button>
                  </form>
                  <form action={moveService}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="dir" value="down" />
                    <button type="submit" disabled={n === services.length - 1} className={SMALL}>
                      Move down
                    </button>
                  </form>
                  <form action={setServiceActive}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="active" value={s.active ? "0" : "1"} />
                    <button type="submit" className={SMALL}>
                      {s.active ? "Hide" : "Show"}
                    </button>
                  </form>
                  <form action={deleteService} className="ml-auto">
                    <input type="hidden" name="id" value={s.id} />
                    <button type="submit" className="text-xs font-semibold text-danger hover:underline">
                      Delete
                    </button>
                  </form>
                </div>
              </div>
            </details>
          </li>
        ))}
        {services.length === 0 && <li className="text-sm text-ink-faint">No services yet.</li>}
      </ul>

      <InvitesSection open={sp.invites === "open"} />
    </main>
  );
}
