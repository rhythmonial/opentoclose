import { dashboardSections } from "./DashboardSections";
import { requireStaffPage } from "@/lib/staff";
import { ensureSupportTasks } from "@/lib/supportTasks";

export default async function DashboardHome() {
  const me = await requireStaffPage();
  if (me.isDev) await ensureSupportTasks();

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">
        Dashboard
      </h1>
      <p className="mt-1.5 text-sm text-ink-soft">
        Everything running through OTC Setup, at a glance.
      </p>

      {await dashboardSections({ userId: me.id, isDev: me.isDev })}
    </main>
  );
}
