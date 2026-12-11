"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Tables } from "@/lib/supabase/types";
import { CONTACT_STAGES } from "@/lib/contactStages";
import { CAMPAIGN_FROM_EMAIL, CAMPAIGN_FROM_NAME, MERGE_FIELDS, renderCampaign, type Recipient } from "@/lib/campaignRender";
import {
  cancelCampaign,
  countRecipients,
  type Audience,
  deleteCampaign,
  duplicateCampaign,
  saveCampaign,
  sendBatch,
  sendTest,
  startCampaign,
  type CampaignDraft,
} from "../actions";

type Campaign = Tables<"email_campaigns">;
const INPUT = "w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent";
const LABEL = "text-xs font-semibold text-ink-soft";

export function CampaignEditor({
  campaign,
  tagOptions,
  stageCounts,
  sample,
  stats,
  canSend,
}: {
  campaign: Campaign;
  tagOptions: [string, number][];
  stageCounts: Record<string, number>;
  sample: Recipient;
  stats: Record<string, number>;
  canSend: boolean;
}) {
  const router = useRouter();
  const editable = campaign.status === "draft" || campaign.status === "scheduled";
  const [d, setD] = useState<CampaignDraft>({
    name: campaign.name,
    subject: campaign.subject,
    preview_text: campaign.preview_text,
    format: campaign.format === "html" ? "html" : "markdown",
    body: campaign.body,
    tags: campaign.tags,
    exclude_tags: campaign.exclude_tags,
    stages: campaign.stages,
  });
  const [saveState, setSaveState] = useState<"saved" | "changed" | "saving" | "error">("saved");
  const [audience, setAudience] = useState<Audience | null>(null);
  const count = audience?.total ?? null;
  const chosen = d.stages.length > 0 || d.tags.length > 0;
  const [testTo, setTestTo] = useState(CAMPAIGN_FROM_EMAIL);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [progress, setProgress] = useState<{ total: number; left: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [wide, setWide] = useState(true);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const set = <K extends keyof CampaignDraft>(k: K, v: CampaignDraft[K]) => {
    setD((o) => ({ ...o, [k]: v }));
    setSaveState("changed");
  };

  // Saves a moment after the last change.
  useEffect(() => {
    if (!editable || saveState !== "changed") return;
    const t = window.setTimeout(async () => {
      setSaveState("saving");
      const res = await saveCampaign(campaign.id, d);
      setSaveState(res.ok ? "saved" : "error");
    }, 1200);
    return () => window.clearTimeout(t);
  }, [d, saveState, editable, campaign.id]);

  // Who it goes to.
  const tagKey = `${d.tags.join(",")}|${d.exclude_tags.join(",")}|${d.stages.join(",")}`;
  useEffect(() => {
    let live = true;
    const t = window.setTimeout(async () => {
      const n = await countRecipients(d.tags, d.exclude_tags, d.stages);
      if (live) setAudience(n);
    }, 300);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tagKey]);

  const preview = useMemo(() => renderCampaign(d, sample, "#unsubscribe"), [d, sample]);

  const toggleTag = (list: "tags" | "exclude_tags", t: string) => {
    const other = list === "tags" ? "exclude_tags" : "tags";
    setD((o) => ({
      ...o,
      [list]: o[list].includes(t) ? o[list].filter((x) => x !== t) : [...o[list], t],
      [other]: o[other].filter((x) => x !== t),
    }));
    setSaveState("changed");
  };

  const insert = (text: string) => {
    const el = bodyRef.current;
    if (!el) return set("body", d.body + text);
    const start = el.selectionStart ?? d.body.length;
    const end = el.selectionEnd ?? start;
    set("body", d.body.slice(0, start) + text + d.body.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + text.length, start + text.length);
    });
  };

  async function flush() {
    if (editable && saveState !== "saved") {
      const res = await saveCampaign(campaign.id, d);
      setSaveState(res.ok ? "saved" : "error");
      return res.ok;
    }
    return true;
  }

  async function test() {
    setBusy(true);
    setNote(null);
    await flush();
    const res = await sendTest(campaign.id, testTo);
    setBusy(false);
    setNote(res.ok ? { text: `Test sent to ${testTo}.` } : { text: res.error ?? "Couldn't send the test.", bad: true });
  }

  async function sendAll(resume = false) {
    setNote(null);
    if (!resume) {
      if (!d.subject.trim() || !d.body.trim()) return setNote({ text: "Add a subject and a message first.", bad: true });
      if (!chosen || !audience?.total) return setNote({ text: "Pick at least one stage or tag for who gets this.", bad: true });
      const breakdown = CONTACT_STAGES.filter((st) => audience.byStage[st.key])
        .map((st) => `  ${audience.byStage[st.key].toLocaleString()} ${audience.byStage[st.key] === 1 ? st.label : st.plural}`)
        .join("\n");
      if (!window.confirm(`Send "${d.subject}" to ${audience.total.toLocaleString()} people now?\n\n${breakdown}\n\nThis can't be undone.`)) return;
      setBusy(true);
      if (!(await flush())) {
        setBusy(false);
        return setNote({ text: "Couldn't save the campaign.", bad: true });
      }
      const started = await startCampaign(campaign.id);
      if (!started.ok) {
        setBusy(false);
        return setNote({ text: started.error ?? "Couldn't start sending.", bad: true });
      }
      setProgress({ total: started.total ?? 0, left: started.total ?? 0 });
    } else {
      setBusy(true);
      setProgress({ total: stats.queued + stats.sent + stats.failed, left: stats.queued });
    }
    // Batches until everyone's sent. Keep this page open while it sends.
    for (;;) {
      const res = await sendBatch(campaign.id);
      if (!res.ok) {
        setBusy(false);
        setNote({ text: `Sending paused: ${res.error ?? "something went wrong"}. Fix it, then Resume sending.`, bad: true });
        router.refresh();
        return;
      }
      setProgress((p) => (p ? { ...p, left: res.left ?? 0 } : p));
      if (!res.left) break;
    }
    setBusy(false);
    setNote({ text: "Sent!" });
    router.refresh();
  }

  const sentTo = (stats.sent ?? 0) + (stats.delivered ?? 0) + (stats.bounced ?? 0) + (stats.complained ?? 0);
  const pct = (n: number) => (sentTo ? `${Math.round((n / sentTo) * 100)}%` : "");

  return (
    <div className="mt-5 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/dashboard/contacts/campaigns" className="text-sm font-medium text-accent">
          &larr; All campaigns
        </Link>
        <div className="flex items-center gap-3 text-xs text-ink-faint">
          {editable &&
            (saveState === "saving" ? "Saving…" : saveState === "changed" ? "Unsaved changes" : saveState === "error" ? "Couldn't save" : "Saved")}
          <form action={duplicateCampaign.bind(null, campaign.id)}>
            <button type="submit" className="font-semibold text-accent hover:underline">
              Duplicate
            </button>
          </form>
          {campaign.status !== "sent" && campaign.status !== "sending" && (
            <form
              action={deleteCampaign.bind(null, campaign.id)}
              onSubmit={(e) => {
                if (!window.confirm("Delete this campaign?")) e.preventDefault();
              }}
            >
              <button type="submit" className="font-semibold text-danger hover:underline">
                Delete
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Results once it's gone out. */}
      {!editable && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Sent to", sentTo.toLocaleString(), ""],
            ["Delivered", (stats.delivered ?? 0).toLocaleString(), pct(stats.delivered ?? 0)],
            ["Opened", (stats.opened_at ?? 0).toLocaleString(), pct(stats.opened_at ?? 0)],
            ["Clicked", (stats.clicked_at ?? 0).toLocaleString(), pct(stats.clicked_at ?? 0)],
            ["Bounced", (stats.bounced ?? 0).toLocaleString(), pct(stats.bounced ?? 0)],
            ["Not sent", ((stats.failed ?? 0) + (stats.skipped ?? 0) + (stats.queued ?? 0)).toLocaleString(), ""],
          ].map(([label, n, p]) => (
            <div key={label} className="rounded-xl border border-border bg-surface px-4 py-3">
              <div className="font-caption text-[11px] font-semibold uppercase tracking-wide text-ink-faint">{label}</div>
              <div className="font-display text-2xl font-bold text-navy">
                {n} {p && <span className="text-sm font-semibold text-ink-soft">{p}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* The email. */}
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5">
          <label className="flex flex-col gap-1">
            <span className={LABEL}>Campaign name (only you see this)</span>
            <input value={d.name} disabled={!editable} onChange={(e) => set("name", e.target.value)} className={INPUT} />
          </label>
          <div className="text-xs text-ink-faint">
            From: {CAMPAIGN_FROM_NAME} &lt;{CAMPAIGN_FROM_EMAIL}&gt; &middot; Replies go to {CAMPAIGN_FROM_EMAIL}
          </div>
          <label className="flex flex-col gap-1">
            <span className={LABEL}>Subject</span>
            <input value={d.subject} disabled={!editable} onChange={(e) => set("subject", e.target.value)} className={INPUT} />
          </label>
          <label className="flex flex-col gap-1">
            <span className={LABEL}>Preview text (shows after the subject in the inbox)</span>
            <input value={d.preview_text} disabled={!editable} onChange={(e) => set("preview_text", e.target.value)} className={INPUT} />
          </label>
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={LABEL}>Message</span>
              <div className="flex rounded-lg border border-border p-0.5 text-xs font-semibold">
                {(
                  [
                    ["markdown", "Branded email"],
                    ["html", "My own HTML"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    disabled={!editable}
                    onClick={() => set("format", k)}
                    className={`rounded-md px-2.5 py-1 ${d.format === k ? "bg-accent text-white" : "text-ink-soft"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              ref={bodyRef}
              value={d.body}
              disabled={!editable}
              onChange={(e) => set("body", e.target.value)}
              rows={d.format === "html" ? 20 : 16}
              placeholder={
                d.format === "html"
                  ? "Paste your email's HTML. Your address and an unsubscribe link are added at the bottom."
                  : "Hi {{first_name|there}}!\n\nWrite your email here. Blank lines start new paragraphs.\n\n- Bullets start with a dash\n**bold**, *italic*, [link text](https://…)\n\n[button: Book Your Audit](https://otcsetup.vercel.app/audit)\n\nJosie"
              }
              className={`${INPUT} ${d.format === "html" ? "font-mono text-[12px]" : ""}`}
            />
            {editable && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-ink-faint">Insert:</span>
                {MERGE_FIELDS.map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => insert(code)}
                    title={code}
                    className="rounded-full border border-border px-2 py-0.5 text-ink-soft hover:border-accent hover:text-accent"
                  >
                    {label}
                  </button>
                ))}
                {d.format === "markdown" && (
                  <button
                    type="button"
                    onClick={() => insert("\n\n[button: Button text](https://)\n\n")}
                    className="rounded-full border border-border px-2 py-0.5 text-ink-soft hover:border-accent hover:text-accent"
                  >
                    Button
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Who it goes to. */}
          <div className="flex flex-col gap-2 border-t border-border-soft pt-4">
            <span className={LABEL}>Send to these stages (pick at least one stage or tag)</span>
            <TagChips
              options={CONTACT_STAGES.map((st) => [st.plural, stageCounts[st.key] ?? 0] as [string, number])}
              chosen={CONTACT_STAGES.filter((st) => d.stages.includes(st.key)).map((st) => st.plural)}
              disabled={!editable}
              onToggle={(plural) => {
                const key = CONTACT_STAGES.find((st) => st.plural === plural)?.key;
                if (key) set("stages", d.stages.includes(key) ? d.stages.filter((x) => x !== key) : [...d.stages, key]);
              }}
              tone="accent"
            />
            <span className={`${LABEL} mt-2`}>…with any of these tags, sources or imports (none picked = everyone in the stages above)</span>
            <TagChips options={tagOptions} chosen={d.tags} disabled={!editable} onToggle={(t) => toggleTag("tags", t)} tone="accent" />
            <span className={`${LABEL} mt-2`}>Leave out contacts tagged</span>
            <TagChips options={tagOptions} chosen={d.exclude_tags} disabled={!editable} onToggle={(t) => toggleTag("exclude_tags", t)} tone="danger" />
            {editable && (
              <p className="text-sm text-ink">
                {!chosen ? (
                  <span className="font-semibold text-danger">Pick at least one stage or tag. Nothing is sent until you do.</span>
                ) : (
                  <>
                    Goes to <span className="font-semibold">{count === null ? "…" : count.toLocaleString()}</span> subscribed contact
                    {count === 1 ? "" : "s"}
                    {audience && audience.total > 0 && (
                      <span className="text-ink-soft">
                        {" "}
                        (
                        {CONTACT_STAGES.filter((st) => audience.byStage[st.key])
                          .map((st) => `${audience.byStage[st.key].toLocaleString()} ${audience.byStage[st.key] === 1 ? st.label : st.plural}`)
                          .join(", ")}
                        )
                      </span>
                    )}
                    . Unsubscribed and bounced contacts are always left out.
                  </>
                )}
              </p>
            )}
          </div>
        </div>

        {/* Preview. */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className={LABEL}>
              Preview (as {[sample.first_name, sample.last_name].filter(Boolean).join(" ") || sample.email} would see it)
            </span>
            <div className="flex rounded-lg border border-border p-0.5 text-xs font-semibold">
              <button type="button" onClick={() => setWide(true)} className={`rounded-md px-2.5 py-1 ${wide ? "bg-accent text-white" : "text-ink-soft"}`}>
                Computer
              </button>
              <button type="button" onClick={() => setWide(false)} className={`rounded-md px-2.5 py-1 ${!wide ? "bg-accent text-white" : "text-ink-soft"}`}>
                Phone
              </button>
            </div>
          </div>
          <div className="rounded-xl border border-border bg-surface px-4 py-2 text-sm">
            <div className="font-semibold text-ink">{preview.subject}</div>
            <div className="truncate text-xs text-ink-faint">{d.preview_text || "(no preview text)"}</div>
          </div>
          <div className="flex justify-center rounded-xl border border-border bg-[#eef2f7] p-2">
            <iframe
              title="Email preview"
              srcDoc={preview.html}
              sandbox=""
              className="h-[640px] rounded-lg bg-white"
              style={{ width: wide ? "100%" : 375 }}
            />
          </div>
        </div>
      </div>

      {/* Test and send. */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-4">
        {editable ? (
          <>
            <input value={testTo} onChange={(e) => setTestTo(e.target.value)} className={`${INPUT} w-64`} aria-label="Send a test to" />
            <button
              type="button"
              disabled={busy || !canSend}
              onClick={test}
              className="rounded-lg border border-accent px-4 py-2 text-sm font-semibold text-accent disabled:opacity-40"
            >
              Send test
            </button>
            <button
              type="button"
              disabled={busy || !canSend || !chosen || !count}
              onClick={() => sendAll(false)}
              className="ml-auto rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              Send to {count === null ? "…" : count.toLocaleString()} now
            </button>
          </>
        ) : campaign.status === "sending" ? (
          <>
            <span className="text-sm text-ink">
              {busy ? "Sending… keep this page open." : `Sending paused with ${(stats.queued ?? 0).toLocaleString()} left to send.`}
            </span>
            {!busy && (
              <>
                <button type="button" onClick={() => sendAll(true)} className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white">
                  Resume sending
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (window.confirm("Stop this campaign? The rest won't be sent.")) {
                      await cancelCampaign(campaign.id);
                      router.refresh();
                    }
                  }}
                  className="rounded-lg border border-danger/40 px-4 py-2 text-sm font-semibold text-danger"
                >
                  Stop
                </button>
              </>
            )}
          </>
        ) : (
          <span className="text-sm text-ink-soft">
            {campaign.status === "sent" ? "Sent" : "Stopped"}{" "}
            {campaign.finished_at &&
              new Date(campaign.finished_at).toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" })}
            . Duplicate it to send something similar.
          </span>
        )}
        {progress && busy && (
          <div className="flex w-full items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-bg">
              <div
                className="h-full bg-accent transition-all"
                style={{ width: `${progress.total ? ((progress.total - progress.left) / progress.total) * 100 : 0}%` }}
              />
            </div>
            <span className="text-xs text-ink-soft">
              {(progress.total - progress.left).toLocaleString()} of {progress.total.toLocaleString()}
            </span>
          </div>
        )}
        {!canSend && <p className="w-full text-xs text-ink-faint">Sending turns on once Amazon SES is connected.</p>}
        {note && <p className={`w-full text-sm ${note.bad ? "text-danger" : "text-success"}`}>{note.text}</p>}
      </div>
    </div>
  );
}

function TagChips({
  options,
  chosen,
  disabled,
  onToggle,
  tone,
}: {
  options: [string, number][];
  chosen: string[];
  disabled: boolean;
  onToggle: (t: string) => void;
  tone: "accent" | "danger";
}) {
  if (options.length === 0) return <span className="text-xs text-ink-faint">No tags yet. Tag contacts on the Contacts tab.</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([t, n]) => {
        const on = chosen.includes(t);
        return (
          <button
            key={t}
            type="button"
            disabled={disabled}
            onClick={() => onToggle(t)}
            className={`rounded-full border px-2.5 py-0.5 text-xs ${
              on
                ? tone === "accent"
                  ? "border-accent bg-accent text-white"
                  : "border-danger bg-danger text-white"
                : "border-border text-ink-soft hover:border-accent"
            } disabled:cursor-default`}
          >
            {t.startsWith("source:") ? `Source: ${t.slice(7)}` : t.startsWith("import:") ? `Import: ${t.slice(7)}` : t}{" "}
            <span className={on ? "text-white/80" : "text-ink-faint"}>{n}</span>
          </button>
        );
      })}
    </div>
  );
}
