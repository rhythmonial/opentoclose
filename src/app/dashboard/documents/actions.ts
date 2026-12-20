"use server";

import { createHash, randomUUID } from "crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { cleanState, LIBRARY_CATEGORIES } from "@/lib/documentLibrary";
import { carryDecisions } from "@/lib/docMatch";
import type { ContractBlank } from "@/lib/contractBlanks";

const UUID = /^[0-9a-f-]{36}$/i;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const orNull = (v: string) => (v === "" ? null : v);

async function dev() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  return profile?.role === "dev" ? { supabase, userId: user.id } : null;
}

function refresh(accountId?: string) {
  revalidatePath("/dashboard/documents");
  if (accountId) revalidatePath(`/dashboard/clients/${accountId}`);
}

// Saves a reviewed client contract to the library as a blank form: a copy of
// the PDF and its field layout, kept once per state or per brokerage.
export async function promoteToLibrary(formData: FormData) {
  const ctx = await dev();
  const docId = text(formData, "document_id");
  if (!ctx || !UUID.test(docId)) return;
  const { supabase, userId } = ctx;

  const scope = text(formData, "scope") === "brokerage" ? "brokerage" : "state";
  const state = cleanState(text(formData, "state"));
  const brokerage = text(formData, "brokerage").slice(0, 120);
  if (scope === "state" && !state) return;
  if (scope === "brokerage" && !brokerage) return;
  const category = text(formData, "category");

  const { data: doc } = await supabase.from("contract_documents").select("*").eq("id", docId).single();
  if (!doc) return;

  const { data: file } = await supabase.storage.from("contract-docs").download(doc.storage_path);
  if (!file) return;
  const bytes = Buffer.from(await file.arrayBuffer());
  const hash = createHash("sha256").update(bytes).digest("hex");

  const path = `library/${randomUUID()}.pdf`;
  const { error: upErr } = await supabase.storage
    .from("contract-docs")
    .upload(path, bytes, { contentType: "application/pdf" });
  if (upErr) return;

  const { error } = await supabase.from("document_library").insert({
    scope,
    state: orNull(state),
    brokerage: scope === "brokerage" ? brokerage : null,
    category: (LIBRARY_CATEGORIES as readonly string[]).includes(category) ? category : null,
    name: (text(formData, "name") || doc.file_name.replace(/\.pdf$/i, "")).slice(0, 200),
    form_code: orNull(text(formData, "form_code").slice(0, 60)),
    version: orNull(text(formData, "version").slice(0, 60)),
    storage_path: path,
    file_name: doc.file_name,
    file_size: doc.file_size,
    file_hash: hash,
    page_count: doc.page_count,
    blanks: doc.blanks,
    blank_count: doc.blank_count,
    confirmed_pages: doc.confirmed_pages,
    workflow_field_ids: doc.workflow_field_ids,
    workflow_fields: doc.workflow_fields,
    source_document_id: doc.id,
    created_by: userId,
  });
  if (error) {
    await supabase.storage.from("contract-docs").remove([path]);
    return;
  }
  refresh(doc.client_account_id);
}

// Copies a library form's reviewed layout and field mapping onto a client's
// uploaded contract, so it skips the document builder.
export async function applyLibraryDoc(formData: FormData) {
  const ctx = await dev();
  const docId = text(formData, "document_id");
  const libId = text(formData, "library_id");
  if (!ctx || !UUID.test(docId) || !UUID.test(libId)) return;
  const { supabase } = ctx;

  const { data: lib } = await supabase.from("document_library").select("*").eq("id", libId).single();
  if (!lib) return;
  const { data: doc } = await supabase
    .from("contract_documents")
    .select("client_account_id, page_count")
    .eq("id", docId)
    .single();
  if (!doc) return;
  // Only the same number of pages lines up; anything else needs the builder.
  if (doc.page_count !== lib.page_count) return;

  const now = new Date().toISOString();
  await supabase
    .from("contract_documents")
    .update({
      blanks: lib.blanks,
      blank_count: lib.blank_count,
      confirmed_pages: lib.confirmed_pages,
      workflow_field_ids: lib.workflow_field_ids,
      workflow_fields: lib.workflow_fields,
      workflow_fields_updated_at: now,
      reviewed_at: now,
    })
    .eq("id", docId);
  refresh(doc.client_account_id);
}

// For a version that differs from the saved form: carries the saved form's
// decisions onto the fields that match, and leaves the document unreviewed so
// only what changed gets answered in the builder.
export async function startFromLibraryDoc(formData: FormData) {
  const ctx = await dev();
  const docId = text(formData, "document_id");
  const libId = text(formData, "library_id");
  if (!ctx || !UUID.test(docId) || !UUID.test(libId)) return;
  const { supabase } = ctx;

  const { data: lib } = await supabase.from("document_library").select("blanks").eq("id", libId).single();
  const { data: doc } = await supabase
    .from("contract_documents")
    .select("client_account_id, blanks")
    .eq("id", docId)
    .single();
  if (!lib || !doc) return;

  const blanks = carryDecisions((doc.blanks ?? []) as ContractBlank[], (lib.blanks ?? []) as ContractBlank[]);
  await supabase
    .from("contract_documents")
    .update({ blanks, blank_count: blanks.length })
    .eq("id", docId);
  refresh(doc.client_account_id);
}

export async function deleteLibraryDoc(formData: FormData) {
  const ctx = await dev();
  const id = text(formData, "id");
  if (!ctx || !UUID.test(id)) return;
  const { supabase } = ctx;
  const { data: lib } = await supabase.from("document_library").select("storage_path").eq("id", id).single();
  if (!lib) return;
  await supabase.from("document_library").delete().eq("id", id);
  await supabase.storage.from("contract-docs").remove([lib.storage_path]);
  refresh();
}

export async function updateAccountDetails(formData: FormData) {
  const ctx = await dev();
  const accountId = text(formData, "account_id");
  if (!ctx || !UUID.test(accountId)) return;
  await ctx.supabase
    .from("client_accounts")
    .update({
      state: orNull(cleanState(text(formData, "state"))),
      brokerage: orNull(text(formData, "brokerage").slice(0, 120)),
    })
    .eq("id", accountId);
  refresh(accountId);
}
