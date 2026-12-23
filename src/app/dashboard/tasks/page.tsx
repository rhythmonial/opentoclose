import { Fragment } from "react";
import { redirect } from "next/navigation";
import { UrlDetails } from "@/components/UrlDetails";
import { loadAuditChecklist } from "@/lib/auditChecklistServer";
import { AuditChecklistEditor } from "./AuditChecklistEditor";
import { ExpandAllButton } from "@/components/ExpandAllButton";
import { lessonKeyFor } from "@/lib/reportChecklist";
import { createClient } from "@/lib/supabase/server";
import { StaffToggle } from "@/components/StaffToggle";
import { LessonPanel } from "@/components/LessonPanel";
import { LessonTypeSelect } from "@/components/LessonTypeSelect";
import { ConfiguratorVideoField, VideoFields } from "@/components/VideoFields";
import { MarkdownTextarea } from "@/components/MarkdownTextarea";
import { SaveStepButton } from "@/components/SaveStepButton";
import { StepResourcesEditor } from "@/components/StepResourcesEditor";
import { SortableGroup } from "@/components/dnd/SortableGroup";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { AddStepDialog } from "@/components/AddStepDialog";
import { MoveSectionSelect } from "@/components/MoveSectionSelect";
import { MoveStepSelect, type SectionTarget } from "@/components/MoveStepSelect";
import { PublishToggle } from "@/components/PublishToggle";
import { RenameButton } from "@/components/RenameButton";
import { startSandbox } from "@/app/dashboard/sandbox-actions";
import {
  updateStep,
  deleteStep,
  deletePillar,
  deleteSection,
  reorderSteps,
  movePillar,
  moveSectionOrder,
  restoreStep,
} from "@/app/profile/setup-steps-actions";
import type { Tables } from "@/lib/supabase/types";
import { stepClientHref } from "@/lib/stepHref";

type SetupStep = Tables<"setup_steps">;
type StepResource = Tables<"setup_step_resources">;

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string } & Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const { error } = params;
  // Which setups and audit steps are open (?setups-<path>=open, ?audit-<step>=open).
  const isOpen = (key: string) => params[key] === "open";
  const openAudit = Object.keys(params).filter((k) => /^(audit|as|ai)-/.test(k) && params[k] === "open");
  const auditChecklist = await loadAuditChecklist();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "dev") {
    redirect("/dashboard");
  }

  const [{ data: steps }, { data: resources }] = await Promise.all([
    supabase.from("setup_steps").select("*").order("path").order("sort_order"),
    supabase.from("setup_step_resources").select("*").order("sort_order"),
  ]);

  const resourcesByStep = new Map<string, StepResource[]>();
  for (const r of resources ?? []) {
    const list = resourcesByStep.get(r.step_id) ?? [];
    list.push(r);
    resourcesByStep.set(r.step_id, list);
  }

  // The most recent lessons deleted and not restored since.
  const { data: deletions } = await supabase
    .from("setup_content_history")
    .select("row_id, old_row, changed_at")
    .eq("table_name", "setup_steps")
    .eq("operation", "DELETE")
    .order("changed_at", { ascending: false })
    .limit(200);
  const liveIds = new Set((steps ?? []).map((s) => s.id));

  // Existing Setups: each audit section's lesson (untitled sections share
  // their pillar's), and the lessons tied to no section.
  const existingSteps = (steps ?? []).filter((s) => s.path === "existing");
  const existingByKey = new Map(existingSteps.map((s) => [s.key, s]));
  const lessonsBySection: Record<string, React.ReactNode> = {};
  const mirrored = new Set<string>();
  for (const step of auditChecklist)
    step.sections.forEach((sec, i) => {
      const key = lessonKeyFor(step.key, sec, i);
      const lesson = existingByKey.get(key);
      if (!lesson || mirrored.has(key)) return;
      mirrored.add(key);
      lessonsBySection[sec.id ?? `${step.key}:${i}`] = <SetupInstructionsForm step={lesson} />;
    });
  const otherExisting = existingSteps.filter((s) => !mirrored.has(s.key));
  const seen = new Set<string>();
  const recentlyDeleted = (deletions ?? []).filter((d) => {
    if (liveIds.has(d.row_id) || seen.has(d.row_id)) return false;
    seen.add(d.row_id);
    return true;
  });

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">
          Step Builder
        </h1>
        <div className="flex flex-wrap items-center gap-2">
        <a
          href="/dashboard/tasks/backup"
          download
          title="Download every lesson and resource link as a file"
          className="flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink-soft hover:text-ink"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
          </svg>
          Download backup
        </a>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {(
        [
          { path: "custom", title: "New Setups", blurb: "This is the checklist new setups see in their portal." },
        ] as const
      ).map(({ path, title, blurb }) => {
        const pathSteps = (steps ?? []).filter((s) => s.path === path);
        const phases = Array.from(
          new Set(pathSteps.map((s) => s.phase ?? "General")),
        );
        const phaseOptions = Array.from(
          new Set(pathSteps.map((s) => s.phase ?? "")),
        ).map((value) => ({ value, label: value || "General" }));
        const sectionTargets: SectionTarget[] = [];
        for (const s of pathSteps) {
          const phase = s.phase ?? "";
          if (
            !sectionTargets.some(
              (t) => t.phase === phase && t.section === s.section,
            )
          ) {
            sectionTargets.push({
              phase,
              phaseLabel: phase || "General",
              section: s.section,
            });
          }
        }
        const sectionsByPhase: Record<string, string[]> = {};
        for (const phase of phases) {
          sectionsByPhase[phase] = Array.from(
            new Set(
              pathSteps
                .filter((s) => (s.phase ?? "General") === phase)
                .map((s) => s.section),
            ),
          );
        }

        const visiblePathSteps = pathSteps;
        const visiblePhases = phases;

        return (
          <Fragment key={path}>
          <UrlDetails param={`setups-${path}`} open={isOpen(`setups-${path}`)} className="mt-6">
            <summary className="cursor-pointer font-display text-lg font-bold text-ink">
              {title}{" "}
              <span className="text-sm font-normal text-ink-faint">
                ({pathSteps.length} steps)
              </span>
              <a
                href="/portal"
                target="_blank"
                rel="noopener noreferrer"
                title="View the setup page as the client sees it"
                aria-label="View the setup page as the client sees it"
                className="ml-2 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface align-middle text-ink-soft hover:text-accent"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </a>
            </summary>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-ink-soft">
                {blurb} Edit it here
                &mdash; changes show up immediately, no code or redeploy needed.
              </p>
              <div className="flex items-center gap-2">
                {(path === "custom"
                  ? ([
                      { value: "free", label: "View as Free" },
                      { value: "custom", label: "View as Setup" },
                    ] as const)
                  : []
                ).map((opt) => (
                  <form key={opt.value} action={startSandbox}>
                    <input type="hidden" name="tier" value={opt.value} />
                    <button
                      type="submit"
                      className="shrink-0 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-ink-soft"
                    >
                      {opt.label}
                    </button>
                  </form>
                ))}
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-3">
              {visiblePhases.map((phase, phasePosition) => {
                const phaseSteps = visiblePathSteps.filter(
                  (s) => (s.phase ?? "General") === phase,
                );
                const sections = Array.from(
                  new Set(phaseSteps.map((s) => s.section)),
                );

                const rawPhase = phaseSteps[0]?.phase ?? "";
                const phaseIndex = phases.indexOf(phase);

                return (
                  // Keyed by position so renaming a pillar or section keeps
                  // it open instead of remounting it.
                  <div key={phasePosition} className="relative">
                  <details data-group="pillar" className="rounded-xl border border-border-soft bg-bg p-4">
                    <summary className="cursor-pointer pr-32 font-display text-base font-bold text-ink">
                      <RenameButton
                        kind="pillar"
                        path={path}
                        phase={rawPhase}
                        currentName={phase}
                        siblingNames={phaseOptions
                          .map((o) => o.value)
                          .filter((v) => v && v !== rawPhase)}
                      />
                      <ExpandAllButton name={phase} />
                      <span className="ml-1.5 text-xs font-normal text-ink-faint">
                        ({phaseSteps.length})
                      </span>
                      <AddStepDialog
                        mode="section"
                        path={path}
                        phase={rawPhase}
                        where={phase}
                      />
                    </summary>


                    {sections.map((section, sectionPosition) => {
                      const sectionSteps = phaseSteps.filter(
                        (s) => s.section === section,
                      );
                      const pillarSections = sectionsByPhase[phase] ?? [];
                      const sectionIndex = pillarSections.indexOf(section);

                      return (
                        <div key={sectionPosition} className="relative mt-4">
                        <details data-group="item">
                          <summary className="cursor-pointer pr-44 text-xs font-bold uppercase font-caption leading-7 tracking-wide text-ink-faint">
                            <RenameButton
                              kind="section"
                              path={path}
                              phase={rawPhase}
                              section={section}
                              currentName={section}
                              siblingNames={pillarSections.filter(
                                (n) => n !== section,
                              )}
                            />
                            <span className="ml-1.5 text-[10px] font-normal normal-case text-ink-faint">
                              ({sectionSteps.length})
                            </span>
                            <AddStepDialog
                              mode="lesson"
                              path={path}
                              phase={rawPhase}
                              section={section}
                              where={section}
                            />
                          </summary>


                          <div className="mt-2">
                            <SortableGroup
                              items={sectionSteps.map((step) => ({
                                id: step.id,
                                node: (
                                  <StepEditPanel
                                    step={step}
                                    resources={
                                      resourcesByStep.get(step.id) ?? []
                                    }
                                    sectionTargets={sectionTargets}
                                  />
                                ),
                              }))}
                              onReorder={reorderSteps}
                            />
                          </div>
                        </details>
                          <div className="absolute right-0 top-0 flex items-center gap-2">
                            <MoveSectionSelect
                              path={path}
                              fromPhase={rawPhase}
                              section={section}
                              phases={phaseOptions}
                            />
                            <form action={moveSectionOrder}>
                              <input type="hidden" name="path" value={path} />
                              <input type="hidden" name="phase" value={rawPhase} />
                              <input type="hidden" name="section" value={section} />
                              <input type="hidden" name="direction" value="up" />
                              <button
                                type="submit"
                                disabled={sectionIndex <= 0}
                                title={`Move ${section} up`}
                                aria-label={`Move ${section} up`}
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface text-ink-soft hover:text-ink disabled:opacity-30"
                              >
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="m18 15-6-6-6 6" />
                                </svg>
                              </button>
                            </form>
                            <form action={moveSectionOrder}>
                              <input type="hidden" name="path" value={path} />
                              <input type="hidden" name="phase" value={rawPhase} />
                              <input type="hidden" name="section" value={section} />
                              <input type="hidden" name="direction" value="down" />
                              <button
                                type="submit"
                                disabled={sectionIndex === pillarSections.length - 1}
                                title={`Move ${section} down`}
                                aria-label={`Move ${section} down`}
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface text-ink-soft hover:text-ink disabled:opacity-30"
                              >
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="m6 9 6 6 6-6" />
                                </svg>
                              </button>
                            </form>
                            <form action={deleteSection}>
                            <input type="hidden" name="path" value={path} />
                            <input
                              type="hidden"
                              name="phase"
                              value={rawPhase}
                            />
                            <input
                              type="hidden"
                              name="section"
                              value={section}
                            />
                            <ConfirmDeleteButton title={`Delete the ${section} section`} size="sm" />
                          </form>
                          </div>
                        </div>
                      );
                    })}
                  </details>
                    <div className="absolute right-4 top-4 flex items-center gap-1.5">
                      <form action={movePillar}>
                        <input type="hidden" name="path" value={path} />
                        <input type="hidden" name="phase" value={rawPhase} />
                        <input type="hidden" name="direction" value="up" />
                        <button
                          type="submit"
                          disabled={phaseIndex === 0}
                          title={`Move ${phase} up`}
                          aria-label={`Move ${phase} up`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-ink-soft hover:text-ink disabled:opacity-30"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="m18 15-6-6-6 6" />
                          </svg>
                        </button>
                      </form>
                      <form action={movePillar}>
                        <input type="hidden" name="path" value={path} />
                        <input type="hidden" name="phase" value={rawPhase} />
                        <input type="hidden" name="direction" value="down" />
                        <button
                          type="submit"
                          disabled={phaseIndex === phases.length - 1}
                          title={`Move ${phase} down`}
                          aria-label={`Move ${phase} down`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-ink-soft hover:text-ink disabled:opacity-30"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="m6 9 6 6 6-6" />
                          </svg>
                        </button>
                      </form>
                      <form action={deletePillar}>
                      <input type="hidden" name="path" value={path} />
                      <input type="hidden" name="phase" value={rawPhase} />
                      <ConfirmDeleteButton title={`Delete the ${phase} pillar`} size="md" />
                    </form>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 rounded-xl border border-dashed border-border bg-bg p-4">
              <AddStepDialog mode="pillar" path={path} trigger="+ Add a pillar" />
            </div>
          </UrlDetails>
          </Fragment>
        );
      })}

      {/* Existing Setups: one builder for the audit and the lessons. Each
          audit section is a lesson; lessons not tied to a section (like
          Getting Started's Report Checklist) sit above the pillars. */}
      <UrlDetails param="setups-existing" open={isOpen("setups-existing")} className="mt-6">
        <summary className="cursor-pointer font-display text-lg font-bold text-ink">
          Existing Setups{" "}
          <span className="text-sm font-normal text-ink-faint">({auditChecklist.length + (otherExisting.length ? 1 : 0)} pillars)</span>
          <a
            href="/portal?path=existing"
            target="_blank"
            rel="noopener noreferrer"
            title="View the setup page as the client sees it"
            aria-label="View the setup page as the client sees it"
            className="ml-2 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface align-middle text-ink-soft hover:text-accent"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
          </a>
          <a
            href="/dashboard/tasks/report-preview"
            target="_blank"
            rel="noopener noreferrer"
            title="Preview the audit report, with every item filled in"
            aria-label="Preview the audit report"
            className="ml-2 inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface align-middle text-ink-soft hover:text-accent"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
              <path d="M8 13h8M8 17h5" />
            </svg>
          </a>
        </summary>
        <p className="mt-1 text-sm text-ink-soft">
          The checklist for existing setups (clients who signed up from the audit), built from the audit. Each section is a
          lesson for the client&rsquo;s setup page, and its audit items are what&rsquo;s on the audit form, reports and Report
          Checklist. A section with no items is only a lesson. Changes save as you go; clear a box to go back to the original.
        </p>
        {otherExisting.length > 0 && (
          <details data-group="pillar" className="mt-3 rounded-xl border border-border-soft bg-bg p-4">
            <summary className="cursor-pointer font-display text-base font-bold text-ink">
              {otherExisting[0].phase || "General"}{" "}
              <span className="ml-1 text-xs font-normal text-ink-faint">({otherExisting.length})</span>
            </summary>
            <div className="mt-3 flex flex-col gap-2">
              {otherExisting.map((step) => (
                <div key={step.id}>
                  <div className="mb-1 text-sm font-bold text-ink">{step.title}</div>
                  <SetupInstructionsForm step={step} />
                </div>
              ))}
            </div>
          </details>
        )}
        <AuditChecklistEditor checklist={auditChecklist} open={openAudit} lessons={lessonsBySection} />
      </UrlDetails>

      <details className="mt-8 rounded-xl border border-border bg-surface">
        <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2 px-5 py-3.5">
          <span className="text-[15px] font-bold text-ink">
            Recently deleted ({recentlyDeleted.length})
          </span>
          <span className="text-xs text-ink-faint">
            Restore a deleted lesson with its links and client progress
          </span>
        </summary>
        {recentlyDeleted.length === 0 ? (
          <p className="border-t border-border-soft px-5 py-4 text-sm text-ink-soft">
            Nothing deleted recently.
          </p>
        ) : (
          <ul className="divide-y divide-border-soft border-t border-border-soft">
            {recentlyDeleted.map((d) => {
              const old = d.old_row as Partial<SetupStep>;
              return (
                <li
                  key={d.row_id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">
                      {old.title ?? "Untitled lesson"}
                    </p>
                    <p className="text-xs text-ink-faint">
                      {old.phase || "General"} &rsaquo; {old.section} &middot; Deleted{" "}
                      {new Date(d.changed_at).toLocaleString("en-US", {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  <form action={restoreStep}>
                    <input type="hidden" name="id" value={d.row_id} />
                    <button
                      type="submit"
                      className="rounded-lg border border-accent px-3 py-1.5 text-xs font-semibold text-accent hover:bg-accent-soft"
                    >
                      Restore
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </details>
    </main>
  );
}

// Existing Setups: a section's setup instructions, for our team only (they
// show on the client's page in the dashboard, never to the client).
function SetupInstructionsForm({ step }: { step: SetupStep }) {
  return (
    <form action={updateStep} className="flex flex-col gap-1.5">
      <input type="hidden" name="id" value={step.id} />
      <MarkdownTextarea name="instructions" rows={3} defaultValue={step.instructions ?? ""} placeholder="What our team does for this section" />
      <div>
        <button type="submit" className="rounded-md bg-accent px-3 py-1 text-xs font-semibold text-white">
          Save
        </button>
      </div>
    </form>
  );
}

function StepEditPanel({
  step,
  resources,
  sectionTargets,
}: {
  step: SetupStep;
  resources: StepResource[];
  sectionTargets: SectionTarget[];
}) {
  const moveSelect = (
    <MoveStepSelect
      stepId={step.id}
      stepTitle={step.title}
      currentPhase={step.phase ?? ""}
      currentSection={step.section}
      targets={sectionTargets}
    />
  );

  return (
    <LessonPanel
      formId={`step-form-${step.id}`}
      summary={
        <>
        <div className="min-w-0 flex-1 lg:flex lg:items-center lg:gap-5">
          <div className="flex items-start justify-between gap-3 sm:block">
            <div className="text-sm font-bold text-ink">
              <RenameButton
                kind="lesson"
                stepId={step.id}
                currentName={step.title}
              />
              <StaffToggle
                stepId={step.id}
                value={step.completed_by === "staff"}
              />
              <a
                href={stepClientHref(step)}
                target="_blank"
                rel="noopener noreferrer"
                title="View as the client sees it"
                aria-label="View as the client sees it"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md align-middle text-ink-faint hover:bg-bg hover:text-ink"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </a>
              <LessonTypeSelect stepId={step.id} value={step.step_type} />
              <span className="ml-2 inline-block align-middle">
                <PublishToggle stepId={step.id} value={step.is_published} />
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2 sm:hidden">
              {moveSelect}
              <SaveStepButton formId={`step-form-${step.id}`} />
              <form action={deleteStep}>
                <input type="hidden" name="id" value={step.id} />
                <ConfirmDeleteButton title="Delete this task" size="md" />
              </form>
            </div>
          </div>
        </div>
        <div className="hidden shrink-0 items-center gap-2 sm:flex">
          {moveSelect}
          <SaveStepButton formId={`step-form-${step.id}`} />
          <form action={deleteStep}>
            <input type="hidden" name="id" value={step.id} />
            <ConfirmDeleteButton title="Delete this task" size="md" />
          </form>
        </div>
        </>
      }
    >

      {/* A lesson's video and thumbnail on top, then the description, its
          resource links, and the setup team's instructions. */}
      <form
        id={`step-form-${step.id}`}
        action={updateStep}
        className="mt-3 flex flex-col gap-3 border-t border-border-soft pt-3"
      >
        <input type="hidden" name="id" value={step.id} />
        <VideoFields
          formId={`step-form-${step.id}`}
          defaultVideoUrl={step.video_url}
          defaultThumbnailUrl={step.video_thumbnail_url}
          active={step.step_type === "lesson"}
        />
        {step.step_type !== "lesson" && (
          <p className="text-xs text-ink-faint">
            {step.key === "setup_initiation"
              ? "Configurator: opens the Setup Initiation form at /setup."
              : `Configurator: opens a custom-built page at /configurator/${step.key}.`}
          </p>
        )}
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-ink-soft">Description</span>
          <MarkdownTextarea
            name="description"
            rows={3}
            defaultValue={step.description ?? ""}
          />
        </label>
      </form>

      {/* Configurators: their video link (the "i" by the title), left of
          the resource links. */}
      <div
        className={`mt-3 grid min-w-0 gap-3 ${
          step.step_type !== "lesson" ? "sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" : ""
        }`}
      >
        {step.step_type !== "lesson" && (
          <ConfiguratorVideoField formId={`step-form-${step.id}`} defaultVideoUrl={step.video_url} />
        )}
        <div className="min-w-0">
          <span className="text-xs font-medium text-ink-soft">Resource links</span>
          <div className="mt-1.5">
            <StepResourcesEditor stepId={step.id} initialResources={resources} />
          </div>
        </div>
      </div>

      <label className="mt-3 flex flex-col gap-1.5">
        <span className="text-xs font-medium text-ink-soft">
          Setup Instructions (what the setup team needs to do for this task)
        </span>
        <MarkdownTextarea
          name="instructions"
          rows={6}
          defaultValue={step.instructions ?? ""}
          form={`step-form-${step.id}`}
        />
      </label>

    </LessonPanel>
  );
}
