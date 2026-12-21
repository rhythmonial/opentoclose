"use client";

import { useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import { composePost } from "@/lib/postText";

// For places the site can't post to (a Facebook profile or group): the post
// text ready to copy, the file to download, and a link to the group.
export function PostKit({
  title,
  body,
  captions,
  cta,
  hashtags,
  download,
  groupUrl,
}: {
  title: string;
  body: string | null;
  captions: string[];
  cta: string | null;
  hashtags: string[];
  download: { href: string; name: string } | null;
  groupUrl: string | null;
}) {
  const [pick, setPick] = useState(0);
  const compose = (i: number) => composePost({ title, body, caption: captions[i] ?? "", cta, hashtags });
  const [text, setText] = useState(() => compose(0));

  function choose(i: number) {
    setPick(i);
    setText(compose(i));
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-bold text-ink">Post kit</h4>
        {text && <CopyButton text={text} label="Copy text" />}
      </div>
      <p className="text-xs text-ink-faint">
        For your Facebook profile or group: copy the text, download the file, then post it there.
      </p>
      {captions.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {captions.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => choose(i)}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                pick === i ? "border-accent bg-accent-soft text-accent" : "border-border text-ink-soft hover:text-ink"
              }`}
            >
              Caption {i + 1}
            </button>
          ))}
        </div>
      )}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        placeholder="Fills in from the title, Resource Center description, caption, call to action and hashtags."
        className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent"
      />
      <div className="flex flex-wrap items-center gap-2">
        {download ? (
          <a
            href={download.href}
            download={download.name}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-accent hover:text-accent"
          >
            Download {download.name}
          </a>
        ) : (
          <span className="text-xs text-ink-faint">Upload a file in Prepping to download it here.</span>
        )}
        {groupUrl && (
          <a
            href={groupUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-ink-soft hover:border-accent hover:text-accent"
          >
            Open Facebook group &#8599;
          </a>
        )}
      </div>
    </div>
  );
}
