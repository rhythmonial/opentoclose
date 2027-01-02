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
  className = "rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-ink-soft hover:text-ink",
}: {
  parentId: string | null;
  placeholderId?: string | null;
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(files: FileList) {
    setError(null);
    const db = createClient();
    for (const file of Array.from(files)) {
      setBusy(`Uploading ${file.name}…`);
      const safe = file.name.replace(/[^\w.\- ]+/g, "_").slice(-120);
      const path = `company/${crypto.randomUUID()}/${safe}`;
      const { error: upErr } = await db.storage.from("company-files").upload(path, file, { contentType: file.type || undefined });
      if (upErr) {
        setError(upErr.message);
        break;
      }
      const res = await recordCompanyFile({ parentId, placeholderId, name: file.name, path, size: file.size, mime: file.type });
      if (!res.ok) {
        setError(res.error ?? "Couldn't save that file.");
        break;
      }
    }
    setBusy(null);
    router.refresh();
  }

  return (
    <span className="inline-flex flex-col">
      <label className={`cursor-pointer ${className}`}>
        {busy ?? label}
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
