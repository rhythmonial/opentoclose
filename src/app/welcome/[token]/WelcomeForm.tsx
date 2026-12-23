"use client";

import { useState } from "react";
import { acceptWelcome } from "../actions";

const INPUT = "w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-accent";

export function WelcomeForm({ token, email, next }: { token: string; email: string; next: string }) {
  const [show, setShow] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="flex flex-col gap-4 text-left"
      onSubmit={async (e) => {
        e.preventDefault();
        setSending(true);
        setError("");
        const r = await acceptWelcome(token, new FormData(e.currentTarget), next);
        // Only comes back on a problem (otherwise it goes to their Setup page).
        if (r?.error) {
          setError(r.error);
          setSending(false);
        }
      }}
    >
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">Email</span>
        <input value={email} readOnly autoComplete="username" className={`${INPUT} bg-bg text-ink-soft`} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">Choose a password</span>
        <input name="password" type={show ? "text" : "password"} required minLength={8} autoComplete="new-password" className={INPUT} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">Type it again</span>
        <input name="confirm" type={show ? "text" : "password"} required minLength={8} autoComplete="new-password" className={INPUT} />
      </label>
      <label className="flex items-center gap-2 text-xs text-ink-soft">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password
      </label>
      {error && <p className="text-sm font-semibold text-danger">{error}</p>}
      <button type="submit" disabled={sending} className="rounded-lg bg-accent px-6 py-3 text-sm font-semibold text-white disabled:opacity-60">
        {sending ? "Signing you in..." : "Set password and sign in"}
      </button>
    </form>
  );
}
