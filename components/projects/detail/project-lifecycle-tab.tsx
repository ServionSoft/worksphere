"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { SectionCard } from "@/components/shared/section-card";
import { MilestoneLifecycleBadges } from "@/components/shared/milestone-badge";
import { TaskStatusBadge } from "@/components/shared/status-badge";
import {
  countMilestonesDone,
  getMilestoneLifecycle,
} from "@/lib/milestone-completion";
import { findCurrentPhase } from "@/lib/project-next-step";
import {
  phaseRailClass,
  phaseToneBg,
} from "@/lib/status-colors";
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

function taskStatusLabel(status: Task["status"]) {
  return status.replace(/_/g, " ");
}

export function ProjectLifecycleTab({
  project,
  milestones,
  tasks,
  onOpenTask,
  onOpenMilestone,
}: {
  project: Project;
  milestones: Milestone[];
  tasks: Task[];
  onOpenTask?: (taskId: string) => void;
  onOpenMilestone?: (milestoneId: string) => void;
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
      <SectionCard
        title={
          completed
            ? "Completed"
            : current
              ? "Now"
              : "Phases"
        }
        description={`${doneCount}/${phases.length || 0} done`}
        action={
          current || completed ? (
            <Button
              size="sm"
              variant="outline"
              render={
                <Link
                  href={`/projects/${project.id}?tab=work&view=timeline`}
                />
              }
              nativeButton={false}
            >
              Timeline
              <ArrowRight data-icon="inline-end" />
            </Button>
          ) : (
            <Button
              size="sm"
              render={<Link href={`/projects/${project.id}?tab=agreement`} />}
              nativeButton={false}
            >
              Agreement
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
          </div>
        ) : completed ? (
          <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="size-4 shrink-0" />
            {doneCount} phases · {project.progress}%
          </div>
        ) : (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <CircleDashed className="size-4 shrink-0" />
            Waiting for phases
          </div>
        )}
      </SectionCard>

      <SectionCard title="Phases" bodyClassName="p-0">
        {phases.length === 0 ? (
          <div className="flex flex-wrap gap-2 px-5 py-6">
            <Button
              size="sm"
              variant="outline"
              render={<Link href={`/projects/${project.id}?tab=agreement`} />}
              nativeButton={false}
            >
              Agreement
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
              Milestones
            </Button>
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
                    "border-l-4",
                    phaseRailClass[life.label],
                    phaseToneBg[life.label]
                  )}
                >
                  <button
                    type="button"
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/30 sm:px-5"
                    onClick={() => toggle(m.id)}
                    onDoubleClick={() => onOpenMilestone?.(m.id)}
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
                        <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                          {i + 1}
                          {life.done ? " · DONE" : isCurrent ? " · NOW" : ""}
                        </span>
                        <MilestoneLifecycleBadges milestone={m} />
                      </div>
                      <p className="mt-1 text-sm font-semibold">{m.title}</p>
                      {!open ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {tasksDone}/{phaseTasks.length} tasks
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
                      onOpenTask={onOpenTask}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}

function PhasePlan({
  project,
  milestone,
  tasks,
  allTasks,
  sprints,
  onOpenTask,
}: {
  project: Project;
  milestone: Milestone;
  tasks: Task[];
  allTasks: Task[];
  sprints: Sprint[];
  onOpenTask?: (taskId: string) => void;
}) {
  const currency = milestone.currency || project.currency;
  const deliverables = milestone.deliverables ?? [];
  const skills = milestone.requiredSkills ?? [];

  return (
    <div className="space-y-4 border-t border-border bg-muted/10 px-4 py-4 sm:px-5">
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
          <p className="text-sm text-muted-foreground">No sprints yet.</p>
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
              <Link href={`/projects/${project.id}?tab=work&view=board`} />
            }
            nativeButton={false}
          >
            Open Tasks
          </Button>
        </div>
        {tasks.length === 0 ? (
          <p className="text-sm text-muted-foreground">No tasks yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border bg-card">
            {tasks.map((t) => {
              const subs = allTasks
                .filter((s) => s.parentId === t.id)
                .sort((a, b) => a.order - b.order);
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    className="flex w-full flex-wrap items-start justify-between gap-2 px-3 py-2.5 text-left hover:bg-muted/30"
                    onClick={() => onOpenTask?.(t.id)}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{t.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t.assigneeName || "Unassigned"}
                        {t.dueDate ? ` · ${formatShortDate(t.dueDate)}` : ""}
                      </p>
                    </div>
                    <TaskStatusBadge status={t.status} />
                  </button>
                  {subs.length ? (
                    <ul className="space-y-1 border-l border-border pb-2 pl-3 ml-3">
                      {subs.map((s) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            className="flex w-full flex-wrap items-center justify-between gap-2 px-1 py-1 text-left text-xs hover:bg-muted/30"
                            onClick={() => onOpenTask?.(s.id)}
                          >
                            <span className="text-muted-foreground">{s.title}</span>
                            <span className="capitalize text-muted-foreground">
                              {taskStatusLabel(s.status)}
                            </span>
                          </button>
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
