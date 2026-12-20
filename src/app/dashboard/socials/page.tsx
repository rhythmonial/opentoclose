import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Socials | OTC Setup with Josie" };

// Content > Socials: where social media content will be managed.
export default async function SocialsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev") redirect("/dashboard");

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">Socials</h1>
      <div className="mt-6 rounded-xl border border-dashed border-border bg-surface px-5 py-8 text-sm text-ink-soft">
        Social media content management is coming here.
      </div>
    </main>
  );
}
