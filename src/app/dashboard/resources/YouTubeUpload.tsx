"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { disconnectYouTubeAction, recordYouTubePost, youtubeUploadToken } from "./youtube-actions";

// Sends a Production video straight from the browser to YouTube: the site
// hands over an hour-long token, the browser fetches the file and uploads
// it (with progress), then the YouTube entry under Posted gets the link.
// YouTube doesn't allow < or > in a title or description.
const clean = (s: string, max: number) => s.replace(/[<>]/g, "").slice(0, max);

function tagList(hashtags: string[]) {
  const out: string[] = [];
  let total = 0;
  for (const t of hashtags.map((h) => h.replace(/^#/, "")).filter(Boolean)) {
    if (total + t.length + 1 > 450) break;
    out.push(t);
    total += t.length + 1;
  }
  return out;
}

// The video goes up in 16 MB pieces. If a piece stalls (no progress for a
// minute) or the connection drops, it asks YouTube how much arrived and
// carries on from there, up to 6 times in a row before giving up.
const CHUNK = 16 * 1024 * 1024; // must be a multiple of 256 KB
const STALL_MS = 60_000;

type Step = { done: true; id: string } | { done: false; next: number };

function readAnswer(xhr: XMLHttpRequest): Step {
  if (xhr.status === 308) {
    // "Range: bytes=0-12345" is what YouTube has so far.
    const last = xhr.getResponseHeader("Range")?.match(/-(\d+)$/)?.[1];
    return { done: false, next: last ? Number(last) + 1 : 0 };
  }
  let body: { id?: string; error?: { message?: string } } = {};
  try {
    body = JSON.parse(xhr.responseText);
  } catch {}
  if (xhr.status >= 200 && xhr.status < 300 && body.id) return { done: true, id: body.id };
  throw new Error(body.error?.message ?? `YouTube answered ${xhr.status}.`);
}

function putRange(
  location: string,
  range: string,
  body: Blob | null,
  type: string,
  onProgress?: (loaded: number) => void,
): Promise<Step> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", location);
    xhr.setRequestHeader("Content-Range", range);
    if (body) xhr.setRequestHeader("Content-Type", type);
    let lastMove = Date.now();
    const watch = window.setInterval(() => {
      if (Date.now() - lastMove > STALL_MS) xhr.abort();
    }, 5000);
    const finish = () => window.clearInterval(watch);
    xhr.upload.onprogress = (e) => {
      lastMove = Date.now();
      onProgress?.(e.loaded);
    };
    xhr.onload = () => {
      finish();
      try {
        resolve(readAnswer(xhr));
      } catch (err) {
        reject(err);
      }
    };
    xhr.onerror = () => {
      finish();
      reject(new Error("The connection dropped."));
    };
    xhr.onabort = () => {
      finish();
      reject(new Error("The upload stalled."));
    };
    xhr.send(body);
  });
}

async function sendResumable(location: string, blob: Blob, type: string, onProgress: (sent: number) => void) {
  const total = blob.size;
  let start = 0;
  let failures = 0;
  for (;;) {
    try {
      const end = Math.min(start + CHUNK, total);
      const step = await putRange(location, `bytes ${start}-${end - 1}/${total}`, blob.slice(start, end), type, (loaded) =>
        onProgress(start + loaded),
      );
      if (step.done) return step.id;
      start = step.next;
      failures = 0;
    } catch (err) {
      failures++;
      if (failures > 6) throw new Error(`${err instanceof Error ? err.message : "The upload failed."} Try again.`);
      await new Promise((r) => window.setTimeout(r, 2000 * failures));
      // Ask how much arrived, then carry on from there.
      try {
        const status = await putRange(location, `bytes */${total}`, null, type);
        if (status.done) return status.id;
        start = status.next;
      } catch {}
    }
    onProgress(start);
  }
}

export function YouTubeUpload({
  videoId,
  configured,
  channel,
  connectHref,
  file,
  defaultTitle,
  defaultDescription,
  hashtags,
  defaultSchedule,
  postedUrl,
}: {
  videoId: string;
  configured: boolean;
  channel: string | null;
  connectHref: string;
  file: { url: string; name: string } | null;
  defaultTitle: string;
  defaultDescription: string;
  hashtags: string[];
  defaultSchedule: string; // "YYYY-MM-DDTHH:mm" or ""
  postedUrl: string | null;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(clean(defaultTitle, 100));
  const [description, setDescription] = useState(clean(defaultDescription, 5000));
  const [privacy, setPrivacy] = useState<"public" | "unlisted" | "private">("public");
  const [schedule, setSchedule] = useState(defaultSchedule);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  // Once it's on YouTube (just now, or the link under Posted), the button
  // turns into a green "Uploaded".
  const uploadedUrl = done ?? postedUrl;

  // Leaving the page mid-upload would stop it.
  useEffect(() => {
    if (!step) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [step]);

  async function upload() {
    if (!file) return;
    setError(null);
    setDone(null);
    try {
      setStep("Getting ready...");
      const t = await youtubeUploadToken();
      if (!t.ok) throw new Error(t.error);

      setStep("Getting the video...");
      const fileRes = await fetch(file.url);
      if (!fileRes.ok) throw new Error(`Couldn't get the video file (${fileRes.status}).`);
      const blob = await fileRes.blob();
      const type = blob.type.startsWith("video/") ? blob.type : "video/mp4";

      const publishAt = schedule ? new Date(schedule) : null;
      if (publishAt && publishAt.getTime() < Date.now()) throw new Error("The scheduled time has already passed.");
      const status = publishAt
        ? { privacyStatus: "private", publishAt: publishAt.toISOString(), selfDeclaredMadeForKids: false }
        : { privacyStatus: privacy, selfDeclaredMadeForKids: false };

      setStep("Starting the upload...");
      const init = await fetch(
        "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${t.token}`,
            "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Length": String(blob.size),
            "X-Upload-Content-Type": type,
          },
          body: JSON.stringify({
            snippet: {
              title: clean(title, 100) || "Untitled",
              description: clean(description, 5000),
              tags: tagList(hashtags),
              categoryId: "27", // Education
            },
            status,
          }),
        },
      );
      const location = init.headers.get("Location");
      if (!init.ok || !location) {
        const body = (await init.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(body.error?.message ?? `YouTube answered ${init.status}.`);
      }

      const youtubeId = await sendResumable(location, blob, type, (sent) =>
        setStep(`Uploading to YouTube... ${Math.floor((sent / blob.size) * 100)}%`),
      );

      setStep("Saving...");
      await recordYouTubePost(videoId, youtubeId, schedule ? schedule.slice(0, 10) : null);
      setDone(`https://www.youtube.com/watch?v=${youtubeId}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The upload didn't work.");
    } finally {
      setStep(null);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent";
  const labelClass = "flex flex-col gap-1 text-xs font-semibold text-ink-soft";

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-bold text-ink">Post to YouTube</h4>
        {channel && (
          <span className="text-xs text-ink-faint">
            {channel}
            <button
              type="button"
              onClick={async () => {
                if (!window.confirm(`Disconnect ${channel}? You can connect it again any time.`)) return;
                await disconnectYouTubeAction();
                router.refresh();
              }}
              className="ml-2 font-semibold text-ink-soft hover:text-danger"
            >
              Disconnect
            </button>
          </span>
        )}
      </div>

      {!configured ? (
        <p className="text-xs text-ink-faint">YouTube isn&rsquo;t set up yet: its Google keys need to be added in Vercel.</p>
      ) : !channel ? (
        <div>
          <p className="mb-2 text-xs text-ink-faint">Connect your channel once, then upload from here.</p>
          <a href={connectHref} className="inline-block rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-white hover:opacity-90">
            Connect YouTube
          </a>
        </div>
      ) : uploadedUrl && !step ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-success px-3.5 py-2 text-sm font-semibold text-white">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M20 6 9 17l-5-5" />
            </svg>
            Uploaded
          </span>
          <a href={uploadedUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-accent">
            Open on YouTube &#8599;
          </a>
        </div>
      ) : !file ? (
        <p className="text-xs text-ink-faint">Upload the video file in Prepping first.</p>
      ) : (
        <>
          <label className={labelClass}>
            Title ({title.length}/100)
            <input value={title} onChange={(e) => setTitle(clean(e.target.value, 100))} className={inputClass} />
          </label>
          <label className={labelClass}>
            Description
            <textarea value={description} onChange={(e) => setDescription(clean(e.target.value, 5000))} rows={6} className={inputClass} />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              Who can see it
              <select
                value={schedule ? "scheduled" : privacy}
                onChange={(e) => {
                  if (e.target.value === "scheduled") return;
                  setSchedule("");
                  setPrivacy(e.target.value as typeof privacy);
                }}
                className={inputClass}
              >
                {schedule && <option value="scheduled">Private until the scheduled time</option>}
                <option value="public">Public</option>
                <option value="unlisted">Unlisted (anyone with the link)</option>
                <option value="private">Private</option>
              </select>
            </label>
            <label className={labelClass}>
              Schedule (optional)
              <input type="datetime-local" value={schedule} onChange={(e) => setSchedule(e.target.value)} className={inputClass} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={upload}
              disabled={Boolean(step)}
              className="rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60"
            >
              {schedule ? "Upload and schedule" : "Upload to YouTube"}
            </button>
            {step && <span className="text-xs font-semibold text-ink-soft">{step} Keep this page open.</span>}
          </div>
          {error && <p className="text-xs font-semibold text-danger">{error}</p>}
        </>
      )}
    </div>
  );
}
