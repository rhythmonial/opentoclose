"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { createIntakeForm } from "../client-service/actions";

export function NewFormButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await createIntakeForm();
          if ("id" in r && r.id) router.push(`/dashboard/intake?form=${r.id}`);
        })
      }
      className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
    >
      New form
    </button>
  );
}
