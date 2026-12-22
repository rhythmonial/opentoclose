"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { addTeamMember } from "./actions";

const input = "w-full rounded-md border border-border bg-bg px-2.5 py-1.5 text-sm text-ink outline-none focus:border-accent";

// The + inside Team Members: adds someone to the team from our end
// (no email goes to them). The form opens over the page, outside the
// <summary>, so typing in it doesn't open or close the section.
export function AddTeamMemberButton({ accountId, hasOwner }: { accountId: string; hasOwner: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", phone: "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  return (
    <>
      <button
        type="button"
        title="Add a team member"
        aria-label="Add a team member"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setError("");
          setOpen(true);
        }}
        className="flex h-7 items-center gap-1 rounded-lg border border-border bg-surface px-2.5 text-xs font-semibold text-ink-soft hover:border-accent hover:text-accent"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
        Add
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 px-4" onClick={() => !saving && setOpen(false)}>
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                setSaving(true);
                setError("");
                const r = await addTeamMember({ accountId, ...f });
                setSaving(false);
                if (!r.ok) return setError(r.error ?? "Couldn't add them.");
                setF({ firstName: "", lastName: "", email: "", phone: "" });
                setOpen(false);
                router.refresh();
              }}
              className="flex w-full max-w-md flex-col gap-3 rounded-xl border border-border bg-surface p-5 shadow-xl"
            >
              <h2 className="font-display text-lg font-bold text-ink">Add a team member</h2>
              <p className="text-xs text-ink-soft">
                They&rsquo;re added as {hasOwner ? "an admin" : "the owner"} on this account. No email goes out; they can set a
                password later with Forgot password.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <input autoFocus required value={f.firstName} onChange={set("firstName")} placeholder="First name" className={input} />
                <input value={f.lastName} onChange={set("lastName")} placeholder="Last name" className={input} />
              </div>
              <input required type="email" value={f.email} onChange={set("email")} placeholder="Email" className={input} />
              <input type="tel" value={f.phone} onChange={set("phone")} placeholder="Phone (optional)" className={input} />
              {error && <p className="text-sm font-semibold text-danger">{error}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" disabled={saving} onClick={() => setOpen(false)} className="rounded-md px-3 py-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded-md bg-accent px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60">
                  {saving ? "Adding..." : "Add"}
                </button>
              </div>
            </form>
          </div>,
          document.body,
        )}
    </>
  );
}
