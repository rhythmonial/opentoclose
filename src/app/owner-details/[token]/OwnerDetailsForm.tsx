"use client";

import { useState } from "react";
import { submitOwnerDetails } from "../actions";

const INPUT = "w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-accent";

function formatPhone(raw: string) {
  const d = raw.replace(/\D/g, "").replace(/^1(?=\d{10})/, "").slice(0, 10);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
}

export function OwnerDetailsForm({ token }: { token: string }) {
  const [phone, setPhone] = useState("");
  const [show, setShow] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<null | { emailed?: string }>(null);
  const [isOwner, setIsOwner] = useState("");

  if (done) {
    return (
      <div className="rounded-xl border border-success/30 bg-success-soft px-5 py-4 text-sm text-success">
        <div className="font-bold">Thank you, we have it.</div>
        <p className="mt-1">
          {done.emailed
            ? `We emailed ${done.emailed} a link to choose a password and sign in. Once they're in, they can add the rest of the team.`
            : "We'll set your account up under the owner and send them a link to sign in. Team members can be added after that."}
        </p>
      </div>
    );
  }
  return (
    <form
      className="grid grid-cols-1 gap-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setSending(true);
        setError("");
        const r = await submitOwnerDetails(token, new FormData(e.currentTarget));
        setSending(false);
        if (r.ok && r.next) window.location.href = r.next;
        else if (r.ok) setDone({ emailed: r.emailed });
        else setError(r.error ?? "Something went wrong. Please try again.");
      }}
    >
      <label className="flex flex-col gap-1.5 sm:col-span-2">
        <span className="text-sm font-medium text-ink">Are you the account owner?</span>
        <select name="is_owner" required value={isOwner} onChange={(e) => setIsOwner(e.target.value)} className={INPUT}>
          <option value="" disabled>
            Select one
          </option>
          <option value="yes">Yes, I&rsquo;m the account owner</option>
          <option value="no">No, I&rsquo;m on the team</option>
        </select>
        {isOwner === "yes" && (
          <span className="text-xs text-ink-faint">After you send this, you&rsquo;ll choose a password to sign in.</span>
        )}
        {isOwner === "no" && (
          <span className="text-xs text-ink-faint">We&rsquo;ll email the owner a link to sign in. They can add you to the team after.</span>
        )}
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">Owner&rsquo;s First Name</span>
        <input name="first_name" required maxLength={100} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">Owner&rsquo;s Last Name</span>
        <input name="last_name" required maxLength={100} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">Owner&rsquo;s Email</span>
        <input name="email" type="email" required maxLength={200} className={INPUT} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">Owner&rsquo;s Phone</span>
        <input
          name="phone"
          type="tel"
          inputMode="numeric"
          required
          pattern="\d{3}-\d{3}-\d{4}"
          title="A 10-digit phone number: xxx-xxx-xxxx"
          value={phone}
          onChange={(e) => setPhone(formatPhone(e.target.value))}
          className={INPUT}
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">Owner&rsquo;s OTC Username</span>
        <input name="otc_username" required maxLength={200} autoComplete="off" className={INPUT} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">Owner&rsquo;s OTC Password</span>
        <span className="relative">
          <input name="otc_password" type={show ? "text" : "password"} required maxLength={200} autoComplete="new-password" className={`${INPUT} pr-16`} />
          <button type="button" onClick={() => setShow(!show)} className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-ink-faint hover:text-accent">
            {show ? "Hide" : "Show"}
          </button>
        </span>
      </label>
      <p className="-mt-1 text-xs text-ink-faint sm:col-span-2">The password is encrypted when it&rsquo;s saved and only used for your setup.</p>
      <div className="flex flex-col items-center gap-2 sm:col-span-2">
        {error && <p className="text-sm font-semibold text-danger">{error}</p>}
        <button type="submit" disabled={sending} className="w-full rounded-lg bg-accent px-8 py-3 text-sm font-semibold text-white disabled:opacity-60 sm:w-auto">
          {sending ? "Sending..." : "Send"}
        </button>
      </div>
    </form>
  );
}
