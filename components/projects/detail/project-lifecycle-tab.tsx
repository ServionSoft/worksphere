"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Route,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { SectionCard } from "@/components/shared/section-card";
import { MilestoneLifecycleBadges } from "@/components/shared/milestone-badge";
import {
  countMilestonesDone,
  getMilestoneLifecycle,
} from "@/lib/milestone-completion";
import {
  listApiProjectSprints,
  type Sprint,
} from "@/lib/api/workspace-api";
import { isApiDataSource } from "@/lib/data-source";
import { formatCurrency, formatShortDate } from "@/lib/format";
import { useWorkspaceStore } from "@/lib/workspace-store";
import type { Milestone, Project, Task } from "@/lib/types";
import { cn } from "@/lib/utils";

function orderedPhases(milestones: Milestone[]) {
  return [...milestones].sort(
    (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
  );
}

function findCurrentPhase(milestones: Milestone[]) {
  const ordered = orderedPhases(milestones);
  return (
    ordered.find((m) => {
      const life = getMilestoneLifecycle(m);
      return !life.done && (m.status === "in_progress" || m.progress > 0);
    }) ??
    ordered.find((m) => !getMilestoneLifecycle(m).done) ??
    null
  );
}

function taskStatusLabel(status: Task["status"]) {
  return status.replace(/_/g, " ");
}

export function ProjectLifecycleTab({
  project,
  milestones,
  tasks,
}: {
  project: Project;
  milestones: Milestone[];
  tasks: Task[];
}) {
  const { workspace } = useWorkspaceStore();
  const phases = orderedPhases(milestones);
  const current = findCurrentPhase(milestones);
  const doneCount = countMilestonesDone(milestones);
  const completed = project.status === "completed";

  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);

  const defaultOpenId =
    current?.id ?? phases[0]?.id ?? null;

  useEffect(() => {
    setOpenId(defaultOpenId);
  }, [project.id, defaultOpenId]);

  useEffect(() => {
    if (!isApiDataSource() || !workspace?.id) {
      setSprints([]);
      return;
    }
    let cancelled = false;
    void listApiProjectSprints(workspace.id, project.id)
      .then((rows) => {
        if (!cancelled) setSprints(rows);
      })
      .catch(() => {
        if (!cancelled) setSprints([]);
      });
    return () => {
      cancelled = true;
    };
  }, [workspace?.id, project.id]);

  const sprintsByMilestone = useMemo(() => {
    const map = new Map<string, Sprint[]>();
    for (const sp of sprints) {
      const list = map.get(sp.milestoneId) ?? [];
      list.push(sp);
      map.set(sp.milestoneId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.sprintNumber - b.sprintNumber);
    }
    return map;
  }, [sprints]);

  function toggle(id: string) {
    setOpenId((prev) => (prev === id ? null : id));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-md border border-border bg-muted/20 px-3.5 py-3">
        <p className="text-sm font-medium">Lifecycle</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Har phase ka poora plan yahan khulta hai — scope, acceptance,
          deliverables, sprint, tasks, money. Live phase auto-open; kisi bhi
          phase pe click karke detail dekho.
        </p>
      </div>

      <SectionCard
        title={
          completed
            ? "Project lifecycle completed"
            : current
              ? "Current phase"
              : "Waiting for phases"
        }
        description={
          completed
            ? "Saari phases DONE. Neeche kisi phase pe click karke uska full plan dekho."
            : current
              ? "Yeh phase process mein hai — neeche uska poora plan open hai."
              : "Pehle Client agreement approve karo — phir phases yahan aa jayengi."
        }
        action={
          current || completed ? (
            <Button
              size="sm"
              variant="outline"
              render={
                <Link
                  href={`/projects/${project.id}?tab=work&view=milestones`}
                />
              }
              nativeButton={false}
            >
              Edit in Work
              <ArrowRight data-icon="inline-end" />
            </Button>
          ) : (
            <Button
              size="sm"
              render={<Link href={`/projects/${project.id}?tab=agreement`} />}
              nativeButton={false}
            >
              Client agreement
              <ArrowRight data-icon="inline-end" />
            </Button>
          )
        }
      >
        {current && !completed ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-lg font-semibold">{current.title}</p>
              <MilestoneLifecycleBadges milestone={current} />
            </div>
            <Progress value={current.progress} className="h-2" />
            <p className="text-xs text-muted-foreground">
              {doneCount}/{phases.length} phases done · this phase{" "}
              {current.progress}%
            </p>
          </div>
        ) : completed ? (
          <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="size-4 shrink-0" />
            {doneCount}/{phases.length || doneCount} phases closed · project{" "}
            {project.progress}% delivered
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <CircleDashed className="size-4 shrink-0" />
            Abhi koi phase list nahi — agreement approve / milestones generate
            karo.
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="SDLC phases — full plan"
        description={`${doneCount}/${phases.length || 0} done · click a phase to open its plan`}
        bodyClassName="p-0"
      >
        {phases.length === 0 ? (
          <div className="flex flex-col items-start gap-3 px-5 py-8">
            <p className="text-sm text-muted-foreground">
              Phases Client agreement se aati hain. Approve ke baad Planning →
              Design → Development yahan full detail ke saath dikhengi.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                render={<Link href={`/projects/${project.id}?tab=agreement`} />}
                nativeButton={false}
              >
                Client agreement
              </Button>
              <Button
                size="sm"
                variant="outline"
                render={
                  <Link
                    href={`/projects/${project.id}?tab=work&view=milestones`}
                  />
                }
                nativeButton={false}
              >
                Create milestones
              </Button>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {phases.map((m, i) => {
              const life = getMilestoneLifecycle(m);
              const isCurrent = !completed && current?.id === m.id;
              const open = openId === m.id;
              const phaseTasks = tasks
                .filter((t) => t.milestoneId === m.id && !t.parentId)
                .sort((a, b) => a.order - b.order);
              const phaseSprints = sprintsByMilestone.get(m.id) ?? [];
              const tasksDone = phaseTasks.filter(
                (t) => t.status === "done"
              ).length;

              return (
                <li
                  key={m.id}
                  className={cn(
                    life.done && "bg-emerald-500/[0.03]",
                    isCurrent && !life.done && "bg-foreground/[0.03]"
                  )}
                >
                  <button
                    type="button"
                    className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/30 sm:px-5"
                    onClick={() => toggle(m.id)}
                    aria-expanded={open}
                  >
                    <ChevronDown
                      className={cn(
                        "mt-1 size-4 shrink-0 text-muted-foreground transition-transform",
                        open && "rotate-180"
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "text-[11px] font-medium uppercase tracking-wide",
                            life.done
                              ? "text-emerald-700 dark:text-emerald-400"
                              : isCurrent
                                ? "text-foreground"
                                : "text-muted-foreground"
                          )}
                        >
                          Phase {i + 1}
                          {life.done
                            ? " · DONE"
                            : isCurrent
                              ? " · NOW"
                              : " · NEXT"}
                        </span>
                        <MilestoneLifecycleBadges milestone={m} />
                      </div>
                      <p className="mt-1 text-sm font-semibold">{m.title}</p>
                      {!open ? (
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                          {m.description ||
                            (life.done
                              ? "Completed"
                              : isCurrent
                                ? `${m.progress}% in progress — open for full plan`
                                : "Waiting · open for planned detail")}
                          {phaseTasks.length
                            ? ` · ${tasksDone}/${phaseTasks.length} tasks`
                            : ""}
                          {phaseSprints.length
                            ? ` · ${phaseSprints.length} sprint${
                                phaseSprints.length === 1 ? "" : "s"
                              }`
                            : ""}
                        </p>
                      ) : null}
                      {!open && (isCurrent || (!life.done && m.progress > 0)) ? (
                        <Progress value={m.progress} className="mt-2 h-1.5" />
                      ) : null}
                    </div>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {m.progress}%
                    </span>
                  </button>

                  {open ? (
                    <PhasePlan
                      project={project}
                      milestone={m}
                      tasks={phaseTasks}
                      allTasks={tasks}
                      sprints={phaseSprints}
                      isCurrent={isCurrent}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Route className="size-3.5 shrink-0" />
        Edit / generate: Work → Milestones ya Sprints. Yeh tab sirf clear plan +
        progress dikhata hai.
      </p>
    </div>
  );
}

function PhasePlan({
  project,
  milestone,
  tasks,
  allTasks,
  sprints,
  isCurrent,
}: {
  project: Project;
  milestone: Milestone;
  tasks: Task[];
  allTasks: Task[];
  sprints: Sprint[];
  isCurrent: boolean;
}) {
  const currency = milestone.currency || project.currency;
  const deliverables = milestone.deliverables ?? [];
  const skills = milestone.requiredSkills ?? [];

  return (
    <div className="space-y-4 border-t border-border bg-muted/10 px-4 py-4 sm:px-5">
      {isCurrent ? (
        <p className="rounded-md border border-border bg-card px-3 py-2 text-xs font-medium">
          Process mein — yeh phase ab execute ho raha hai.
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Meta
          label="Due"
          value={
            milestone.dueDate ? formatShortDate(milestone.dueDate) : "Not set"
          }
        />
        <Meta
          label="Estimate"
          value={
            milestone.estimatedDays
              ? `${milestone.estimatedDays} day${
                  milestone.estimatedDays === 1 ? "" : "s"
                }`
              : "—"
          }
        />
        <Meta
          label="Client price"
          value={
            milestone.clientPrice != null
              ? formatCurrency(milestone.clientPrice, currency)
              : "—"
          }
        />
        <Meta
          label="Dev budget"
          value={
            milestone.developerBudget != null
              ? formatCurrency(milestone.developerBudget, currency)
              : "—"
          }
        />
      </div>

      <Progress value={milestone.progress} className="h-2" />

      <DetailBlock
        title="Scope / plan"
        body={
          milestone.description ||
          milestone.publicDescription ||
          "No scope text on this phase yet."
        }
      />

      <DetailBlock
        title="Acceptance criteria"
        body={
          milestone.acceptanceCriteria?.trim() ||
          "No acceptance criteria recorded."
        }
      />

      <div>
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Deliverables
        </p>
        {deliverables.length ? (
          <ul className="mt-1.5 list-inside list-disc space-y-1 text-sm">
            {deliverables.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">None listed.</p>
        )}
      </div>

      {skills.length ? (
        <div className="flex flex-wrap gap-1.5">
          {skills.map((s) => (
            <Badge key={s} variant="secondary" className="capitalize">
              {s}
            </Badge>
          ))}
        </div>
      ) : null}

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Sprints in this phase
          </p>
          <Button
            size="xs"
            variant="ghost"
            render={
              <Link href={`/projects/${project.id}?tab=work&view=sprints`} />
            }
            nativeButton={false}
          >
            Open Sprints
          </Button>
        </div>
        {sprints.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No sprint linked yet. Create under Work → Sprints.
          </p>
        ) : (
          <ul className="space-y-2">
            {sprints.map((sp) => (
              <li
                key={sp.id}
                className="rounded-md border border-border bg-card px-3 py-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">
                    #{sp.sprintNumber} {sp.name}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    <Badge variant="outline" className="capitalize">
                      {sp.status}
                    </Badge>
                    <Badge variant="secondary">{sp.progress}%</Badge>
                  </div>
                </div>
                {sp.description ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {sp.description}
                  </p>
                ) : null}
                <p className="mt-1 text-xs text-muted-foreground">
                  Tasks {sp.doneTaskCount}/{sp.taskCount}
                  {sp.startDate || sp.endDate
                    ? ` · ${sp.startDate ? formatShortDate(sp.startDate) : "?"} → ${
                        sp.endDate ? formatShortDate(sp.endDate) : "?"
                      }`
                    : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Tasks ({tasks.filter((t) => t.status === "done").length}/
            {tasks.length})
          </p>
          <Button
            size="xs"
            variant="ghost"
            render={
              <Link href={`/projects/${project.id}?tab=work&view=tasks`} />
            }
            nativeButton={false}
          >
            Open Tasks
          </Button>
        </div>
        {tasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No tasks on this phase yet.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border bg-card">
            {tasks.map((t) => {
              const subs = allTasks
                .filter((s) => s.parentId === t.id)
                .sort((a, b) => a.order - b.order);
              return (
                <li key={t.id} className="px-3 py-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{t.title}</p>
                      {t.description ? (
                        <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                          {t.description}
                        </p>
                      ) : null}
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t.assigneeName || "Unassigned"}
                        {t.dueDate ? ` · due ${formatShortDate(t.dueDate)}` : ""}
                      </p>
                    </div>
                    <Badge
                      variant={t.status === "done" ? "secondary" : "outline"}
                      className="capitalize"
                    >
                      {taskStatusLabel(t.status)}
                    </Badge>
                  </div>
                  {subs.length ? (
                    <ul className="mt-2 space-y-1 border-l border-border pl-3">
                      {subs.map((s) => (
                        <li
                          key={s.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <span className="text-muted-foreground">
                            {s.title}
                            {s.assigneeName ? ` · ${s.assigneeName}` : ""}
                          </span>
                          <span className="capitalize text-muted-foreground">
                            {taskStatusLabel(s.status)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border bg-card px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-0.5 text-sm font-medium">{value}</p>
    </div>
  );
}

function DetailBlock({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-foreground/90">
        {body}
      </p>
    </div>
  );
}
