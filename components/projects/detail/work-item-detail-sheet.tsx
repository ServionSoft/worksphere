"use client";

import { useMemo } from "react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { MilestoneLifecycleBadges } from "@/components/shared/milestone-badge";
import { PriorityBadge } from "@/components/shared/priority-badge";
import { TaskStatusBadge } from "@/components/shared/status-badge";
import { formatCurrency, formatShortDate } from "@/lib/format";
import { getMilestoneLifecycle } from "@/lib/milestone-completion";
import { phaseRailClass } from "@/lib/status-colors";
import type { Milestone, Project, Task } from "@/lib/types";
import { cn } from "@/lib/utils";

export type WorkItemSelection =
  | { kind: "milestone"; id: string }
  | { kind: "task"; id: string }
  | null;

export function WorkItemDetailSheet({
  open,
  onOpenChange,
  selection,
  project,
  milestones,
  tasks,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selection: WorkItemSelection;
  project: Project;
  milestones: Milestone[];
  tasks: Task[];
}) {
  const milestone =
    selection?.kind === "milestone"
      ? milestones.find((m) => m.id === selection.id) ?? null
      : null;
  const task =
    selection?.kind === "task"
      ? tasks.find((t) => t.id === selection.id) ?? null
      : null;

  const childTasks = useMemo(() => {
    if (!milestone) return [];
    return tasks
      .filter((t) => t.milestoneId === milestone.id && !t.parentId)
      .sort((a, b) => a.order - b.order);
  }, [milestone, tasks]);

  const subtasks = useMemo(() => {
    if (!task) return [];
    return tasks
      .filter((t) => t.parentId === task.id)
      .sort((a, b) => a.order - b.order);
  }, [task, tasks]);

  const parentMilestone =
    task?.milestoneId != null
      ? milestones.find((m) => m.id === task.milestoneId) ?? null
      : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
      >
        {milestone ? (
          <MilestoneBody
            project={project}
            milestone={milestone}
            childTasks={childTasks}
          />
        ) : task ? (
          <TaskBody task={task} parentMilestone={parentMilestone} subtasks={subtasks} />
        ) : (
          <>
            <SheetHeader className="border-b border-border px-4 py-4">
              <SheetTitle>Details</SheetTitle>
              <SheetDescription>Select a phase or task.</SheetDescription>
            </SheetHeader>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function MilestoneBody({
  project,
  milestone,
  childTasks,
}: {
  project: Project;
  milestone: Milestone;
  childTasks: Task[];
}) {
  const life = getMilestoneLifecycle(milestone);
  const currency = milestone.currency || project.currency;
  const done = childTasks.filter((t) => t.status === "done").length;

  return (
    <>
      <SheetHeader
        className={cn(
          "shrink-0 border-b border-border border-l-4 px-4 py-4",
          phaseRailClass[life.label]
        )}
      >
        <div className="flex flex-wrap items-center gap-2 pr-8">
          <MilestoneLifecycleBadges milestone={milestone} />
        </div>
        <SheetTitle className="mt-1 text-lg">{milestone.title}</SheetTitle>
        <SheetDescription className="sr-only">Phase details</SheetDescription>
        <Progress value={milestone.progress} className="mt-3 h-1.5" />
        <p className="mt-1 text-xs tabular-nums text-muted-foreground">
          {milestone.progress}% · {done}/{childTasks.length} tasks
        </p>
      </SheetHeader>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <MetaGrid
          items={[
            {
              label: "Due",
              value: milestone.dueDate ? formatShortDate(milestone.dueDate) : "—",
            },
            {
              label: "Estimate",
              value: milestone.estimatedDays
                ? `${milestone.estimatedDays}d`
                : "—",
            },
            {
              label: "Client",
              value:
                milestone.clientPrice != null
                  ? formatCurrency(milestone.clientPrice, currency)
                  : "—",
            },
            {
              label: "Dev budget",
              value:
                milestone.developerBudget != null
                  ? formatCurrency(milestone.developerBudget, currency)
                  : "—",
            },
          ]}
        />

        <Block
          title="Scope"
          body={
            milestone.description ||
            milestone.publicDescription ||
            "No scope yet."
          }
        />
        <Block
          title="Acceptance"
          body={milestone.acceptanceCriteria?.trim() || "—"}
        />

        {(milestone.deliverables?.length ?? 0) > 0 ? (
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Deliverables
            </p>
            <ul className="mt-1.5 list-inside list-disc space-y-1 text-sm">
              {milestone.deliverables.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div>
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Tasks
          </p>
          {childTasks.length === 0 ? (
            <p className="mt-1 text-sm text-muted-foreground">None yet.</p>
          ) : (
            <ul className="mt-2 divide-y divide-border rounded-md border border-border">
              {childTasks.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-2 px-3 py-2"
                >
                  <span className="truncate text-sm">{t.title}</span>
                  <TaskStatusBadge status={t.status} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

function TaskBody({
  task,
  parentMilestone,
  subtasks,
}: {
  task: Task;
  parentMilestone: Milestone | null;
  subtasks: Task[];
}) {
  return (
    <>
      <SheetHeader className="shrink-0 border-b border-border px-4 py-4">
        <div className="flex flex-wrap items-center gap-2 pr-8">
          <TaskStatusBadge status={task.status} />
          <PriorityBadge priority={task.priority} />
        </div>
        <SheetTitle className="mt-1 text-lg">{task.title}</SheetTitle>
        <SheetDescription className="sr-only">Task details</SheetDescription>
        {parentMilestone ? (
          <p className="mt-1 text-xs text-muted-foreground">
            Phase · {parentMilestone.title}
          </p>
        ) : null}
      </SheetHeader>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <MetaGrid
          items={[
            {
              label: "Assignee",
              value: task.assigneeName || "Unassigned",
            },
            {
              label: "Due",
              value: task.dueDate ? formatShortDate(task.dueDate) : "—",
            },
            {
              label: "Start",
              value: task.startDate ? formatShortDate(task.startDate) : "—",
            },
            {
              label: "Estimate",
              value:
                task.estimatedHours != null ? `${task.estimatedHours}h` : "—",
            },
          ]}
        />

        <Block title="Description" body={task.description || "—"} />
        <Block
          title="Acceptance"
          body={task.acceptanceCriteria?.trim() || "—"}
        />

        {(task.deliverables?.length ?? 0) > 0 ? (
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Deliverables
            </p>
            <ul className="mt-1.5 list-inside list-disc space-y-1 text-sm">
              {task.deliverables!.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {subtasks.length > 0 ? (
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Subtasks
            </p>
            <ul className="mt-2 space-y-1">
              {subtasks.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <span className="truncate text-muted-foreground">{s.title}</span>
                  <Badge variant="outline" className="capitalize">
                    {s.status.replace(/_/g, " ")}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </>
  );
}

function MetaGrid({
  items,
}: {
  items: Array<{ label: string; value: string }>;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-md border border-border bg-muted/20 px-3 py-2"
        >
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
            {item.label}
          </p>
          <p className="mt-0.5 text-sm font-medium">{item.value}</p>
        </div>
      ))}
    </div>
  );
}

function Block({ title, body }: { title: string; body: string }) {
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
