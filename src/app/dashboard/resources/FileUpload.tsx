"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

const BUCKET = "resource-files";
const MAX_BYTES = 50 * 1024 * 1024;

// Uploads a file (any type, up to 50 MB) for a Production item and puts its
// public link and storage path in the enclosing form, alongside a link box
// that can hold a link instead.
export function FileUpload({
  url,
  filePath,
  accept,
}: {
  url: string;
  filePath: string;
  accept?: string;
}) {
  const [link, setLink] = useState(url);
  const [path, setPath] = useState(filePath);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null);
    if (file.size > MAX_BYTES) return setError("That file is over 50 MB. Upload it elsewhere and paste the link.");
    setBusy(true);
    const supabase = createClient();
    const safe = file.name.replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "-").slice(-120) || "file";
    const dest = `${crypto.randomUUID()}/${safe}`;
    const { error: err } = await supabase.storage.from(BUCKET).upload(dest, file, {
      contentType: file.type || undefined,
    });
    setBusy(false);
    if (err) return setError(err.message);
    setPath(dest);
    setLink(supabase.storage.from(BUCKET).getPublicUrl(dest).data.publicUrl);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <input
        name="source_url"
        type="url"
        value={link}
        onChange={(e) => {
          setLink(e.target.value);
          // A typed link replaces an uploaded file.
          if (path) setPath("");
        }}
        placeholder="https:// (or upload a file)"
        className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent"
      />
      <input type="hidden" name="file_path" value={path} />
      <label className="flex flex-wrap items-center gap-2 text-xs font-normal text-ink-soft">
        <span className="cursor-pointer rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold text-ink hover:border-accent">
          {busy ? "Uploading…" : path ? "Replace file" : "Upload a file"}
        </span>
        <input
          type="file"
          accept={accept}
          disabled={busy}
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = "";
          }}
        />
        {path && !busy && <span className="truncate">Uploaded: {path.split("/").pop()}</span>}
      </label>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
