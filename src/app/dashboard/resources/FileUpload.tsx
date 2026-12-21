"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { startUpload } from "./upload-actions";

const BUCKET = "resource-files";
const SUPABASE_MAX = 50 * 1024 * 1024;

// Uploads a file (any type) for a Production item and puts its storage path
// in the enclosing form, alongside a link box that can hold a link instead.
// Files go to the private S3 bucket (up to 5 GB); where S3 isn't set up
// (preview builds), to Supabase storage (up to 50 MB).
export function FileUpload({
  url,
  filePath,
  viewLink,
  accept,
}: {
  url: string;
  filePath: string;
  // A signed link to the uploaded file, to check it.
  viewLink?: string | null;
  accept?: string;
}) {
  const [link, setLink] = useState(url);
  const [path, setPath] = useState(filePath);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = progress !== null;

  // PUT with progress (fetch can't report upload progress).
  function put(to: string, file: File, type: string) {
    return new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", to);
      xhr.setRequestHeader("Content-Type", type);
      xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status}).`)));
      xhr.onerror = () => reject(new Error("Upload failed. Check your connection and try again."));
      xhr.send(file);
    });
  }

  async function upload(file: File) {
    setError(null);
    setProgress(0);
    try {
      const type = file.type || "application/octet-stream";
      const start = await startUpload({ fileName: file.name, contentType: type, size: file.size });
      if (start.ok) {
        await put(start.url, file, type);
        setPath(start.key);
        // The file is private; it's opened through the site, not a link.
        setLink("");
        return;
      }
      if (!start.notConfigured) throw new Error(start.error);

      if (file.size > SUPABASE_MAX) throw new Error("That file is over 50 MB.");
      const supabase = createClient();
      const safe = file.name.replace(/[^\w.\- ]+/g, "").replace(/\s+/g, "-").slice(-120) || "file";
      const dest = `${crypto.randomUUID()}/${safe}`;
      const { error: err } = await supabase.storage.from(BUCKET).upload(dest, file, { contentType: file.type || undefined });
      if (err) throw new Error(err.message);
      setPath(dest);
      setLink(supabase.storage.from(BUCKET).getPublicUrl(dest).data.publicUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setProgress(null);
    }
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
        placeholder={path ? "Uploaded file (or paste a link instead)" : "https:// (or upload a file)"}
        className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent"
      />
      <input type="hidden" name="file_path" value={path} />
      <div className="flex flex-wrap items-center gap-2 text-xs font-normal text-ink-soft">
        <label className="cursor-pointer rounded-lg border border-border bg-surface px-3 py-1.5 font-semibold text-ink hover:border-accent">
          {busy ? `Uploading… ${progress}%` : path ? "Replace file" : "Upload a file"}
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
        </label>
        {path && !busy && (
          <span className="truncate">
            Uploaded: {path.split("/").pop()}
            {path === filePath && viewLink && (
              <>
                {" "}
                &middot;{" "}
                <a href={viewLink} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent">
                  Open
                </a>
              </>
            )}
            {path !== filePath && " (save to keep it)"}
          </span>
        )}
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
