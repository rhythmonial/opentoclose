"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { inviteTeammate } from "./team-actions";

export function InviteTeammateNow({ memberId, disabled }: { memberId: string; disabled?: boolean }) {
  const router = useRouter();
  const [state, setState] = useState("");
  return (
    <button
      type="button"
      disabled={disabled || state === "..." || state === "Sent"}
      onClick={async () => {
        setState("...");
        const r = await inviteTeammate(memberId);
        setState(r.ok ? "Sent" : (r.error ?? "Couldn't send it."));
        if (r.ok) router.refresh();
      }}
      className="rounded-md border border-accent px-2.5 py-1 text-xs font-semibold text-accent hover:bg-accent-soft disabled:opacity-60"
    >
      {state || "Send invite"}
    </button>
  );
}
