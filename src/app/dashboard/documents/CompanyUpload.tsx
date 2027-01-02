"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { recordCompanyFile } from "./company-actions";

// Uploads company files into a folder, or one file into a placeholder.
export function CompanyUpload({
  parentId,
  placeholderId = null,
  label = "Upload",
  title,
  className = "rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-ink-soft hover:text-ink",
  onDone,
}: {
  parentId: string | null;
  placeholderId?: string | null;
  label?: React.ReactNode;
  title?: string;
  className?: string;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(files: FileList) {
    setError(null);
    let failed = false;
    const db = createClient();
    for (const file of Array.from(files)) {
      setBusy(`Uploading ${file.name}…`);
      const safe = file.name.replace(/[^\w.\- ]+/g, "_").slice(-120);
      const path = `company/${crypto.randomUUID()}/${safe}`;
      const { error: upErr } = await db.storage.from("company-files").upload(path, file, { contentType: file.type || undefined });
      if (upErr) {
        setError(upErr.message);
        failed = true;
        break;
      }
      const res = await recordCompanyFile({ parentId, placeholderId, name: file.name, path, size: file.size, mime: file.type });
      if (!res.ok) {
        setError(res.error ?? "Couldn't save that file.");
        failed = true;
        break;
      }
    }
    setBusy(null);
    router.refresh();
    if (!failed) onDone?.();
  }

  return (
    <span className="inline-flex flex-col">
      <label title={busy ?? title} aria-label={title} className={`cursor-pointer ${busy ? "opacity-60" : ""} ${className}`}>
        {busy && typeof label === "string" ? busy : label}
        <input
          type="file"
          multiple={!placeholderId}
          className="sr-only"
          disabled={Boolean(busy)}
          onChange={(e) => {
            if (e.target.files?.length) upload(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      {error && <span className="mt-1 text-xs text-danger">{error}</span>}
    </span>
  );
}
