"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

// A Creation item's thumbnail: an image uploaded to the public bucket (its
// link goes in the form as thumbnail_url), shown on its Library card.
export function ThumbnailUpload({ url }: { url: string }) {
  const [src, setSrc] = useState(url);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    if (!file.type.startsWith("image/")) return setError("Pick an image (JPG, PNG or WebP).");
    if (file.size > 10 * 1024 * 1024) return setError("That image is over 10 MB.");
    setBusy(true);
    try {
      const db = createClient();
      const safe = file.name.replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "-").slice(-80) || "thumbnail";
      const dest = `thumbnails/${crypto.randomUUID()}/${safe}`;
      const { error: err } = await db.storage.from("resource-files").upload(dest, file, { contentType: file.type });
      if (err) throw new Error(err.message);
      setSrc(db.storage.from("resource-files").getPublicUrl(dest).data.publicUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <input type="hidden" name="thumbnail_url" value={src} />
      <div className="flex h-16 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="text-[11px] text-ink-faint">No thumbnail</span>
        )}
      </div>
      <div className="flex flex-col items-start gap-1">
        <label className="cursor-pointer rounded-lg border border-border px-3 py-1 text-xs font-semibold text-ink-soft hover:text-ink">
          {busy ? "Uploading…" : src ? "Replace thumbnail" : "Upload thumbnail"}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f);
              e.target.value = "";
            }}
          />
        </label>
        {src && (
          <button type="button" onClick={() => setSrc("")} className="text-xs font-semibold text-ink-faint hover:text-danger">
            Remove
          </button>
        )}
        {error && <span className="text-xs text-danger">{error}</span>}
      </div>
    </div>
  );
}
