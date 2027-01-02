"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { setUrlParam } from "@/lib/urlState";

type Mode = "task" | "template" | null;

// The + by My Tasks: pick Task (opens the add-task form) or Template (a
// search-or-pick list that opens the template to launch). Which is open is
// in the address (?add=).
export function AddMenu({
  initial,
  templates,
  taskForm,
}: {
  initial: Mode;
  templates: { id: string; name: string }[];
  taskForm: React.ReactNode;
}) {
  const router = useRouter();
  const [mode, setModeState] = useState<Mode>(initial);
  const [menu, setMenu] = useState(false);
  const [query, setQuery] = useState("");
  const setMode = (m: Mode) => {
    setModeState(m);
    setMenu(false);
    setUrlParam("add", m);
  };
  const matches = templates.filter((t) => t.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <>
      <div className="relative">
        <button
          type="button"
          onClick={() => (mode ? setMode(null) : setMenu((v) => !v))}
          aria-label={mode ? "Close" : "Add a task or template"}
          title={mode ? "Close" : "Add a task or template"}
          className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-white hover:opacity-90"
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
            aria-hidden
            className={mode ? "rotate-45 transition-transform" : "transition-transform"}
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        {menu && (
          <div className="absolute right-0 z-20 mt-1 w-40 overflow-hidden rounded-xl border border-border bg-surface py-1 shadow-lg">
            <p className="px-3 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Add a</p>
            {(["task", "template"] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)} className="block w-full px-3 py-1.5 text-left text-sm text-ink hover:bg-bg">
                {m === "task" ? "Task" : "Template"}
              </button>
            ))}
          </div>
        )}
      </div>
      {mode && (
        <div className="order-last w-full">
          {mode === "task" ? (
            taskForm
          ) : (
            <div className="mt-3 rounded-xl border border-border bg-surface p-3">
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search templates"
                className="w-full rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink"
              />
              <ul className="mt-2 max-h-64 overflow-y-auto">
                {matches.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setUrlParam("add", null);
                        router.push(`/dashboard/tasks?view=templates&template=${t.id}#launch`);
                      }}
                      className="block w-full rounded-md px-2 py-1.5 text-left text-sm text-ink hover:bg-bg"
                    >
                      {t.name}
                    </button>
                  </li>
                ))}
                {matches.length === 0 && <li className="px-2 py-1.5 text-sm text-ink-faint">No templates match.</li>}
              </ul>
              <p className="mt-1 text-xs text-ink-faint">Pick one to set its date and launch it.</p>
            </div>
          )}
        </div>
      )}
    </>
  );
}
